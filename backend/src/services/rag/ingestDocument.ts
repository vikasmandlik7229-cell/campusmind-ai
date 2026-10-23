import type { Role } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { embedDocuments } from "../embeddings/voyage";
import { chunkText } from "./chunk";
import { insertChunkWithEmbedding } from "./vectorStore";
import { extractPages, type ExtractedPage, type SourceType } from "./extractText";

export interface IngestOptions {
  title: string;
  category: string;
  filePath: string;
  sourceType: SourceType;
  uploadedById: string;
  departmentId?: string | null;
  accessRole?: Role | null;
  /** Plain-text pages prepended before the file's own extracted pages — e.g. a notice's
   * title+body ahead of an attached PDF's content. */
  extraPages?: ExtractedPage[];
}

/** Reads a document off disk (PDF or plain text/markdown), chunks it page-by-page, embeds every
 * chunk in one batch call, and stores it in the knowledge base. */
export async function ingestDocument(opts: IngestOptions) {
  const filePages = await extractPages(opts.filePath, opts.sourceType);
  const pages = [...(opts.extraPages ?? []), ...filePages];

  const flatChunks: { content: string; pageNumber: number | null }[] = [];
  for (const page of pages) {
    for (const content of chunkText(page.text)) {
      flatChunks.push({ content, pageNumber: page.pageNumber });
    }
  }

  if (flatChunks.length === 0) {
    throw new Error(`Document at ${opts.filePath} produced no chunks (no extractable text)`);
  }

  const document = await prisma.document.create({
    data: {
      title: opts.title,
      category: opts.category,
      filePath: opts.filePath,
      uploadedById: opts.uploadedById,
      departmentId: opts.departmentId ?? null,
      accessRole: opts.accessRole ?? null,
    },
  });

  const embeddings = await embedDocuments(flatChunks.map((c) => c.content));

  for (let i = 0; i < flatChunks.length; i++) {
    await insertChunkWithEmbedding(document.id, i, flatChunks[i].content, embeddings[i], flatChunks[i].pageNumber);
  }

  return { documentId: document.id, chunkCount: flatChunks.length };
}
