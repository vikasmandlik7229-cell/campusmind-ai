import { readFile } from "node:fs/promises";
import pdfParse from "pdf-parse";

export interface ExtractedPage {
  pageNumber: number | null;
  text: string;
}

/** A plain-text/markdown source has no real pagination, so it comes back as a single page. */
async function extractPlainText(filePath: string): Promise<ExtractedPage[]> {
  const text = await readFile(filePath, "utf-8");
  return [{ pageNumber: null, text }];
}

/** Extracts text per-page from a PDF via pdfjs's text-content API (through pdf-parse's
 * `pagerender` hook), so each resulting chunk can carry an accurate page number. */
async function extractPdf(filePath: string): Promise<ExtractedPage[]> {
  const buffer = await readFile(filePath);
  const pages: string[] = [];

  await pdfParse(buffer, {
    pagerender: async (pageData) => {
      const textContent = await pageData.getTextContent();
      let lastY: number | undefined;
      let text = "";
      for (const item of textContent.items as { str: string; transform: number[] }[]) {
        if (lastY === item.transform[5] || lastY === undefined) {
          text += item.str;
        } else {
          text += "\n" + item.str;
        }
        lastY = item.transform[5];
      }
      pages.push(text);
      return text;
    },
  });

  return pages.map((text, i) => ({ pageNumber: i + 1, text }));
}

export type SourceType = "pdf" | "text";

export function detectSourceType(filename: string, mimetype: string): SourceType {
  if (mimetype === "application/pdf" || filename.toLowerCase().endsWith(".pdf")) return "pdf";
  return "text";
}

export function extractPages(filePath: string, sourceType: SourceType): Promise<ExtractedPage[]> {
  return sourceType === "pdf" ? extractPdf(filePath) : extractPlainText(filePath);
}
