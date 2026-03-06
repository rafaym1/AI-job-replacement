import * as cheerio from "cheerio";
import mammoth from "mammoth";

import { SUPPORTED_RESUME_EXTENSIONS, SUPPORTED_RESUME_HELP_TEXT, isTextLikeMime } from "@/lib/profile/resumeFormats";

const MAX_RESUME_SIZE_BYTES = 12 * 1024 * 1024;

export type ResumeExtractionResult = {
  text: string;
  detectedType: "pdf" | "docx" | "doc" | "text" | "markdown" | "rtf" | "html" | "odt" | "csv" | "json" | "unknown";
};

const extensionFromName = (filename: string): string => {
  const lower = filename.toLowerCase().trim();
  const idx = lower.lastIndexOf(".");
  return idx === -1 ? "" : lower.slice(idx);
};

const normalizeExtractedText = (value: string): string =>
  value
    .replace(/\u0000/g, " ")
    .replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const stripRtf = (input: string): string => {
  return input
    .replace(/\\'[0-9a-f]{2}/gi, " ")
    .replace(/\\par[d]?/gi, "\n")
    .replace(/\\tab/gi, " ")
    .replace(/\\[a-z]+\d* ?/gi, " ")
    .replace(/[{}]/g, " ");
};

const extractPrintableRuns = (buffer: Buffer): string => {
  const latin = buffer.toString("latin1");
  const matches = latin.match(/[A-Za-z0-9@._:+#&/,\-() ]{6,}/g);
  if (!matches) return "";
  return matches.join(" ");
};

const decodeTextBuffer = (buffer: Buffer): string => {
  const utf8 = buffer.toString("utf8");
  const utf8Printable = utf8.replace(/[^\x09\x0a\x0d\x20-\x7e]/g, "");
  const utf8Density = utf8.length > 0 ? utf8Printable.length / utf8.length : 0;
  if (utf8Density >= 0.72) {
    return utf8;
  }

  const latin = buffer.toString("latin1");
  const latinPrintable = latin.replace(/[^\x09\x0a\x0d\x20-\x7e]/g, "");
  return latinPrintable.length > utf8Printable.length ? latin : utf8;
};

const inferDetectedType = (extension: string): ResumeExtractionResult["detectedType"] => {
  switch (extension) {
    case ".pdf":
      return "pdf";
    case ".docx":
      return "docx";
    case ".doc":
      return "doc";
    case ".md":
      return "markdown";
    case ".rtf":
      return "rtf";
    case ".html":
    case ".htm":
      return "html";
    case ".odt":
      return "odt";
    case ".csv":
      return "csv";
    case ".json":
      return "json";
    case ".txt":
      return "text";
    default:
      return "unknown";
  }
};

const parseTextLikeContent = (buffer: Buffer, extension: string): string => {
  const decoded = decodeTextBuffer(buffer);

  if (extension === ".html" || extension === ".htm") {
    const $ = cheerio.load(decoded);
    $("script, style, noscript, svg, iframe").remove();
    return $("body").text() || $.text();
  }

  if (extension === ".rtf") {
    return stripRtf(decoded);
  }

  if (extension === ".json") {
    try {
      const parsed = JSON.parse(decoded) as unknown;
      if (typeof parsed === "string") {
        return parsed;
      }
      return JSON.stringify(parsed);
    } catch {
      return decoded;
    }
  }

  return decoded;
};

export const validateResumeUpload = (file: File): void => {
  if (file.size > MAX_RESUME_SIZE_BYTES) {
    throw new Error("Resume exceeds 12MB upload limit.");
  }

  const extension = extensionFromName(file.name);
  const extensionSupported = SUPPORTED_RESUME_EXTENSIONS.includes(extension as (typeof SUPPORTED_RESUME_EXTENSIONS)[number]);
  if (!extensionSupported && !isTextLikeMime(file.type)) {
    throw new Error(`Unsupported CV format. Supported formats: ${SUPPORTED_RESUME_HELP_TEXT}.`);
  }
};

export const extractResumeText = async (file: File): Promise<ResumeExtractionResult> => {
  validateResumeUpload(file);

  const extension = extensionFromName(file.name);
  const detectedType = inferDetectedType(extension);
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  try {
    let extracted = "";

    if (extension === ".pdf") {
      const pdfParserModule = await import("pdf-parse/lib/pdf-parse.js");
      const pdfParse = (pdfParserModule.default ?? pdfParserModule) as (
        dataBuffer: Buffer,
      ) => Promise<{ text?: string }>;
      const parsed = await pdfParse(buffer);
      extracted = parsed.text?.trim() ?? "";
    } else if (extension === ".docx") {
      const parsed = await mammoth.extractRawText({ buffer });
      extracted = parsed.value?.trim() ?? "";
    } else {
      const parsedText = parseTextLikeContent(buffer, extension);
      const printableRuns = extractPrintableRuns(buffer);
      extracted = parsedText.length >= printableRuns.length ? parsedText : printableRuns;
    }

    const normalized = normalizeExtractedText(extracted);
    if (normalized.length < 40) {
      throw new Error(
        `We could not extract enough readable text from this file. Try PDF, DOCX, or paste a summary manually.`,
      );
    }

    return {
      text: normalized,
      detectedType,
    };
  } finally {
    // Best-effort cleanup to keep raw bytes ephemeral.
    buffer.fill(0);
  }
};
