import { randomUUID } from "node:crypto";
import type { Role } from "@prisma/client";
import { prisma } from "../../db/prisma";

/** pgvector columns are `Unsupported` in Prisma, so chunk writes/reads go through raw SQL. */
export async function insertChunkWithEmbedding(
  documentId: string,
  chunkIndex: number,
  content: string,
  embedding: number[],
  pageNumber: number | null = null,
): Promise<string> {
  const id = randomUUID();
  const vectorLiteral = `[${embedding.join(",")}]`;

  await prisma.$executeRaw`
    INSERT INTO "DocumentChunk" (id, "documentId", "chunkIndex", "pageNumber", content, embedding, "createdAt")
    VALUES (${id}, ${documentId}, ${chunkIndex}, ${pageNumber}, ${content}, ${vectorLiteral}::vector, now())
  `;

  return id;
}

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  filePath: string;
  category: string;
  content: string;
  pageNumber: number | null;
  distance: number;
}

/**
 * Finds the chunks most similar to `queryEmbedding` (cosine distance, pgvector `<=>` operator),
 * restricted to documents visible to the asking user's role and department.
 */
export async function similaritySearch(
  queryEmbedding: number[],
  opts: { limit?: number; role: Role; departmentId: string | null },
): Promise<RetrievedChunk[]> {
  const vectorLiteral = `[${queryEmbedding.join(",")}]`;
  const limit = opts.limit ?? 5;

  const rows = await prisma.$queryRaw<RetrievedChunk[]>`
    SELECT
      dc.id AS "chunkId",
      dc."documentId" AS "documentId",
      d.title AS "documentTitle",
      d."filePath" AS "filePath",
      d.category AS "category",
      dc.content AS "content",
      dc."pageNumber" AS "pageNumber",
      dc.embedding <=> ${vectorLiteral}::vector AS "distance"
    FROM "DocumentChunk" dc
    JOIN "Document" d ON d.id = dc."documentId"
    WHERE
      (d."accessRole" IS NULL OR d."accessRole" = ${opts.role}::"Role")
      AND (d."departmentId" IS NULL OR d."departmentId" = ${opts.departmentId})
    ORDER BY dc.embedding <=> ${vectorLiteral}::vector
    LIMIT ${limit}
  `;

  return rows;
}
