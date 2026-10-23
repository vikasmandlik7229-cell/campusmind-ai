import path from "node:path";
import { prisma } from "../db/prisma";
import { ingestDocument } from "../services/rag/ingestDocument";

const KNOWLEDGE_BASE_DIR = path.join(__dirname, "../../knowledge-base");

const DOCS = [
  { file: "library-rules.md", title: "Library Rules and Borrowing Policy", category: "LIBRARY" },
  { file: "exam-schedule-notice.md", title: "End-Semester Examination Schedule", category: "EXAM" },
  { file: "scholarship-info.md", title: "Scholarship Programs", category: "SCHOLARSHIP" },
  { file: "hostel-rules.md", title: "Hostel Rules", category: "GENERAL" },
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const admin = await prisma.user.findUnique({ where: { email: "admin@campusmind.edu" } });
  if (!admin) {
    throw new Error("Admin user not found — run `npm run db:seed --workspace backend` first.");
  }

  for (let i = 0; i < DOCS.length; i++) {
    const doc = DOCS[i];
    const result = await ingestDocument({
      title: doc.title,
      category: doc.category,
      filePath: path.join(KNOWLEDGE_BASE_DIR, doc.file),
      sourceType: "text",
      uploadedById: admin.id,
    });
    console.log(`Ingested "${doc.title}" → ${result.chunkCount} chunks`);

    // Voyage AI's free tier (no payment method on file) is rate-limited to 3 requests/minute.
    if (i < DOCS.length - 1) await sleep(25_000);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
