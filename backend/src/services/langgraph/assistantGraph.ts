import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { complete, completeStructured } from "../llm/groq";
import { embedQuery } from "../embeddings/voyage";
import { similaritySearch, type RetrievedChunk } from "../rag/vectorStore";
import { buildStudentContext, type StudentContext } from "../studentContext";

const IntentSchema = z.object({
  needsKnowledge: z.boolean(),
  needsPersonalData: z.boolean(),
});

const AssistantState = Annotation.Root({
  userId: Annotation<string>(),
  role: Annotation<Role>(),
  departmentId: Annotation<string | null>(),
  question: Annotation<string>(),
  needsKnowledge: Annotation<boolean>(),
  needsPersonalData: Annotation<boolean>(),
  studentContext: Annotation<StudentContext | null>(),
  retrievedChunks: Annotation<RetrievedChunk[]>(),
  answer: Annotation<string>(),
  citations: Annotation<{ documentId: string; title: string }[]>(),
});

type State = typeof AssistantState.State;

/** Step 1: understand_question — a structured (JSON-mode) Groq call decides whether answering
 * needs a knowledge-base lookup, the user's own personal data, or both. */
async function understandQuestion(state: State): Promise<Partial<State>> {
  console.log(`[assistant] understand_question: "${state.question}"`);
  try {
    const intent = await completeStructured(
      "Decide what's needed to answer the user's question about their college. Respond with JSON " +
        '{"needsKnowledge": boolean, "needsPersonalData": boolean}. ' +
        "needsKnowledge: true if it requires looking up college policies, rules, notices, schedules, " +
        "or other shared documents — including whenever the question checks the user's personal data " +
        "against a rule, threshold, or eligibility requirement (e.g. \"is my attendance enough to sit " +
        "for exams\" needs the attendance-eligibility policy as well as the user's own attendance). " +
        "needsPersonalData: true if it requires the asking user's own records (their attendance, " +
        "timetable, library loans/visits, exams). When unsure, prefer setting a flag true over false.",
      state.question,
      IntentSchema,
      100,
    );
    console.log("[assistant] understand_question: intent =", intent);
    return { needsKnowledge: intent.needsKnowledge, needsPersonalData: intent.needsPersonalData };
  } catch (err) {
    // If classification fails for any reason, default to doing both rather than risk an
    // under-informed answer.
    console.warn("[assistant] understand_question: classification failed, defaulting to both", err);
    return { needsKnowledge: true, needsPersonalData: true };
  }
}

/** Routes to whichever of retrieve_knowledge/fetch_student_context are actually needed — both,
 * one, or (falling back to generate_answer directly) neither. LangGraph runs a multi-target
 * return as parallel branches and waits for all of them before the next shared step. */
function routeAfterUnderstand(state: State): string[] {
  const next: string[] = [];
  if (state.needsKnowledge) next.push("retrieve_knowledge");
  if (state.needsPersonalData) next.push("fetch_student_context");
  return next.length > 0 ? next : ["generate_answer"];
}

/** Step 2: retrieve_knowledge — embeds the question and runs the pgvector similarity search,
 * scoped to the user's department. Only reached when understand_question flagged it as needed. */
async function retrieveKnowledge(state: State): Promise<Partial<State>> {
  console.log("[assistant] retrieve_knowledge: running");
  const queryEmbedding = await embedQuery(state.question);
  const retrievedChunks = await similaritySearch(queryEmbedding, {
    role: state.role,
    departmentId: state.departmentId,
    limit: 5,
  });
  console.log(`[assistant] retrieve_knowledge: found ${retrievedChunks.length} chunk(s)`);
  return { retrievedChunks };
}

/** Step 3: fetch_student_context — looks up the authenticated user's own DB rows (attendance,
 * timetable, library status, upcoming exams). Only reached when flagged as needed; resolves to
 * null for non-student users since there's no student profile to fetch. */
async function fetchStudentContext(state: State): Promise<Partial<State>> {
  console.log("[assistant] fetch_student_context: running");
  const studentContext = await buildStudentContext(state.userId);
  return { studentContext };
}

/** Step 4: generate_answer — calls Groq to answer using ONLY the retrieved knowledge and/or
 * fetched student context, citing sources by title, or admitting it doesn't know. Skips the LLM
 * call entirely (cheap short-circuit) when nothing at all was retrieved. */
async function generateAnswer(state: State): Promise<Partial<State>> {
  if (state.retrievedChunks.length === 0 && !state.studentContext) {
    console.log("[assistant] generate_answer: nothing retrieved, skipping the LLM call");
    return {
      answer: "I don't have enough information in the knowledge base or your records to answer that confidently.",
    };
  }

  const context = formatContext(state);
  const systemPrompt =
    "You are CampusMind AI, a college operations assistant. Answer using ONLY the context below. " +
    "When you use a fact from a cited document, mention its title in parentheses. " +
    "If the context does not contain the answer, say you don't know instead of guessing. Be concise.";

  console.log("[assistant] generate_answer: calling Groq");
  const answer = await complete(systemPrompt, `Context:\n${context}\n\nQuestion: ${state.question}`, 600);
  return { answer };
}

/** Step 5: respond — packages the cited sources from whatever knowledge chunks were actually
 * retrieved. No LLM call; this is pure response-shaping. */
async function respond(state: State): Promise<Partial<State>> {
  const citations = Array.from(new Map(state.retrievedChunks.map((c) => [c.documentId, c])).values()).map((c) => ({
    documentId: c.documentId,
    title: c.documentTitle,
  }));
  console.log(`[assistant] respond: ${citations.length} cited source(s)`);
  return { citations };
}

function formatContext(state: State): string {
  const parts: string[] = [];

  if (state.studentContext) {
    parts.push(`Student record:\n${JSON.stringify(state.studentContext, null, 2)}`);
  }

  if (state.retrievedChunks.length > 0) {
    const docs = state.retrievedChunks
      .map((c, i) => `[${i + 1}] (${c.documentTitle}) ${c.content}`)
      .join("\n\n");
    parts.push(`Knowledge base excerpts:\n${docs}`);
  }

  return parts.join("\n\n") || "(no context available)";
}

const compiledGraph = new StateGraph(AssistantState)
  .addNode("understand_question", understandQuestion)
  .addNode("retrieve_knowledge", retrieveKnowledge)
  .addNode("fetch_student_context", fetchStudentContext)
  .addNode("generate_answer", generateAnswer)
  .addNode("respond", respond)
  .addEdge(START, "understand_question")
  .addConditionalEdges("understand_question", routeAfterUnderstand, [
    "retrieve_knowledge",
    "fetch_student_context",
    "generate_answer",
  ])
  .addEdge("retrieve_knowledge", "generate_answer")
  .addEdge("fetch_student_context", "generate_answer")
  .addEdge("generate_answer", "respond")
  .addEdge("respond", END)
  .compile();

export interface AssistantResult {
  answer: string;
  citations: { documentId: string; title: string }[];
}

export async function runAssistantGraph(input: {
  userId: string;
  role: Role;
  departmentId: string | null;
  question: string;
}): Promise<AssistantResult> {
  const result = await compiledGraph.invoke({
    userId: input.userId,
    role: input.role,
    departmentId: input.departmentId,
    question: input.question,
    needsKnowledge: false,
    needsPersonalData: false,
    studentContext: null,
    retrievedChunks: [],
    answer: "",
    citations: [],
  });

  return { answer: result.answer, citations: result.citations };
}
