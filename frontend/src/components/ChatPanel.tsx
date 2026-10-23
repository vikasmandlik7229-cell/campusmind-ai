"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Send, FileText, Bot } from "lucide-react";
import { askAssistant, openDocument, type ChatResponse } from "@/lib/api";

interface Message {
  role: "user" | "assistant";
  text: string;
  citations?: ChatResponse["citations"];
}

const SUGGESTIONS = ["Show my timetable", "Latest notices", "Library timings", "Exam dates"];

export default function ChatPanel() {
  const searchParams = useSearchParams();
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", text: "Hi! Ask me anything about college policies, your attendance, timetable, or the library." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const askedInitial = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function send(question: string) {
    if (!question.trim() || loading) return;
    setMessages((prev) => [...prev, { role: "user", text: question }]);
    setInput("");
    setLoading(true);

    try {
      const res = await askAssistant(question);
      setMessages((prev) => [...prev, { role: "assistant", text: res.answer, citations: res.citations }]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      setMessages((prev) => [...prev, { role: "assistant", text: `Error: ${message}` }]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const q = searchParams.get("q");
    if (q && !askedInitial.current) {
      askedInitial.current = true;
      send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold text-slate-900">AI Assistant</h2>
        <p className="text-xs text-slate-400">Ask anything about your college. I&apos;m here to help!</p>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {messages.map((m, i) => (
          <div key={i} className={"flex items-start gap-2 " + (m.role === "user" ? "flex-row-reverse" : "")}>
            {m.role === "assistant" && (
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
                <Bot size={14} />
              </div>
            )}
            <div
              className={
                "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm " +
                (m.role === "user" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-800")
              }
            >
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.citations && m.citations.length > 0 && (
                <div className="mt-2 space-y-1 border-t border-slate-200 pt-2">
                  <p className="text-xs font-medium text-slate-400">Source:</p>
                  {m.citations.map((c) => (
                    <button
                      key={c.documentId}
                      onClick={() => openDocument(c.documentId, c.title)}
                      className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline"
                    >
                      <FileText size={12} />
                      {c.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && <p className="pl-9 text-xs text-slate-400">Thinking…</p>}
        <div ref={bottomRef} />
      </div>

      <div className="flex flex-wrap gap-2 border-t border-slate-100 px-5 py-3">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => send(s)}
            disabled={loading}
            className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex gap-2 border-t border-slate-100 p-4"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your question..."
          className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="flex items-center justify-center rounded-lg bg-indigo-600 px-4 text-white hover:bg-indigo-700 disabled:opacity-50"
          aria-label="Send"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
