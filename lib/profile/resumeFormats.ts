export const SUPPORTED_RESUME_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".doc",
  ".txt",
  ".md",
  ".rtf",
  ".html",
  ".htm",
  ".odt",
  ".csv",
  ".json",
] as const;

export const SUPPORTED_RESUME_HELP_TEXT = "PDF, DOCX, DOC, TXT, MD, RTF, HTML, ODT, CSV, JSON";

export const RESUME_UPLOAD_ACCEPT =
  ".pdf,.docx,.doc,.txt,.md,.rtf,.html,.htm,.odt,.csv,.json,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/rtf,text/html,application/rtf,application/vnd.oasis.opendocument.text,text/csv,application/json";

export const isTextLikeMime = (mimeType: string): boolean => {
  const normalized = mimeType.toLowerCase();
  if (!normalized) return false;
  return (
    normalized.startsWith("text/") ||
    normalized.includes("json") ||
    normalized.includes("xml") ||
    normalized.includes("csv") ||
    normalized.includes("rtf") ||
    normalized.includes("markdown")
  );
};

