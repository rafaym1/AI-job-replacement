import * as cheerio from "cheerio";

export type UrlExtractionResult = {
  url: string;
  title: string;
  text: string;
};

const cleanText = (input: string): string =>
  input
    .replace(/\s+/g, " ")
    .replace(/[\u0000-\u001f]/g, "")
    .trim();

const isIpv4Private = (hostname: string): boolean => {
  const parts = hostname.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }

  const [a, b] = parts;
  if (a === 10 || a === 127) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 169 && b === 254) return true;
  return false;
};

const isPrivateHostname = (hostname: string): boolean => {
  const normalized = hostname.toLowerCase();
  if (normalized === "localhost" || normalized.endsWith(".local")) return true;
  if (normalized === "::1" || normalized.startsWith("fe80:") || normalized.startsWith("fc") || normalized.startsWith("fd")) {
    return true;
  }
  return isIpv4Private(normalized);
};

export const normalizeProfileUrl = (rawUrl: string): string => {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("Invalid profile URL.");
  }

  const withProtocol = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error("Invalid profile URL.");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Profile URL must start with http:// or https://.");
  }

  if (isPrivateHostname(parsed.hostname)) {
    throw new Error("Please provide a public profile URL.");
  }

  parsed.hash = "";
  return parsed.toString();
};

const parseJsonLdProfile = ($: cheerio.CheerioAPI): string[] => {
  const snippets: string[] = [];
  $("script[type='application/ld+json']").each((_index, element) => {
    try {
      const raw = $(element).contents().text();
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, unknown> | Array<Record<string, unknown>>;
      const records = Array.isArray(parsed) ? parsed : [parsed];
      records.forEach((record) => {
        const maybeName = typeof record.name === "string" ? record.name : "";
        const maybeDescription = typeof record.description === "string" ? record.description : "";
        const maybeHeadline = typeof record.headline === "string" ? record.headline : "";
        [maybeName, maybeHeadline, maybeDescription].forEach((value) => {
          const cleaned = cleanText(value);
          if (cleaned.length >= 24) {
            snippets.push(cleaned);
          }
        });
      });
    } catch {
      // Ignore malformed JSON-LD blocks.
    }
  });
  return snippets;
};

const dedupeSegments = (segments: string[], minLength = 20): string[] => {
  const seen = new Set<string>();
  const output: string[] = [];

  for (const segment of segments) {
    const cleaned = cleanText(segment);
    if (cleaned.length < minLength) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(cleaned);
  }

  return output;
};

const extractProfileTextFromHtml = (html: string): { title: string; text: string } => {
  const $ = cheerio.load(html);
  $("script, style, noscript, svg, iframe").remove();

  const title =
    cleanText(
      $("meta[property='og:title']").attr("content") ||
        $("meta[name='twitter:title']").attr("content") ||
        $("title").first().text(),
    ) || "Portfolio Profile";

  const metaDescription = cleanText(
    $("meta[name='description']").attr("content") ||
      $("meta[property='og:description']").attr("content") ||
      $("meta[name='twitter:description']").attr("content") ||
      "",
  );

  const headingText = dedupeSegments(
    $("h1, h2, h3")
      .toArray()
      .map((node) => $(node).text()),
    10,
  ).slice(0, 24);

  const listText = dedupeSegments(
    $("li")
      .toArray()
      .map((node) => $(node).text()),
    18,
  ).slice(0, 30);

  const paragraphText = dedupeSegments(
    $("p")
      .toArray()
      .map((node) => $(node).text()),
    45,
  ).slice(0, 28);

  const mainText = cleanText($("main, article, section").text()) || cleanText($("body").text());
  const bodySnippet = mainText.slice(0, 8000);

  const jsonLdText = parseJsonLdProfile($);

  const segments = dedupeSegments([title, metaDescription, ...headingText, ...paragraphText, ...listText, ...jsonLdText, bodySnippet], 18);
  return {
    title,
    text: segments.join(" "),
  };
};

export const extractUrlText = async (rawUrl: string): Promise<UrlExtractionResult> => {
  const normalizedUrl = normalizeProfileUrl(rawUrl);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  let html = "";

  try {
    const response = await fetch(normalizedUrl, {
      method: "GET",
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`Could not access URL (${response.status}).`);
    }

    html = await response.text();
    const { title, text } = extractProfileTextFromHtml(html);

    if (!text || text.length < 150) {
      throw new Error(
        "Profile URL has insufficient public content. Please paste a short profile summary.",
      );
    }

    return {
      url: normalizedUrl,
      title,
      text,
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Profile URL request timed out. Please try again.");
    }

    throw error;
  } finally {
    clearTimeout(timeout);
    html = "";
  }
};
