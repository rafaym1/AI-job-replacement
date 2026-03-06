import * as cheerio from "cheerio";
import NodeCache from "node-cache";

import { resourceSchema, type Resource } from "@/lib/schemas";

export type ResourceCandidate = Omit<Resource, "finalRankScore" | "confidenceLabel"> & {
  recencyScore: number;
  trustScore?: number;
  topicMatchScore?: number;
};

const cache = new NodeCache({ stdTTL: 60 * 30, useClones: false });

const TRUSTED_DOMAIN_SUFFIXES = [
  "coursera.org",
  "edx.org",
  "youtube.com",
  "youtu.be",
  "udemy.com",
  "linkedin.com",
  "freecodecamp.org",
  "khanacademy.org",
  "udacity.com",
  "learn.microsoft.com",
  "docs.aws.amazon.com",
  "cloud.google.com",
  "developers.google.com",
  "github.com",
  "developer.mozilla.org",
  "tableau.com",
  "atlassian.com",
  "zapier.com",
] as const;

const isTrustedUrl = (url: string): boolean => {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return TRUSTED_DOMAIN_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
};

const isSearchListingUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const path = parsed.pathname.toLowerCase();
    const search = parsed.search.toLowerCase();

    if (host === "youtube.com" && path === "/results") return true;
    if (host.includes("coursera.org") && path.startsWith("/search")) return true;
    if (host.includes("edx.org") && path.startsWith("/search")) return true;
    if (host.includes("linkedin.com") && path.includes("/learning/search")) return true;
    if (host.includes("learn.microsoft.com") && path.includes("/search/")) return true;
    if (host.includes("freecodecamp.org") && path.includes("/search/")) return true;
    if (search.includes("search=") || search.includes("search_query=") || search.includes("keywords=") || search.includes("query=")) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
};

const titleFromUrl = (url: string): string => {
  try {
    const parsed = new URL(url);
    const slug = parsed.pathname
      .split("/")
      .filter(Boolean)
      .pop()
      ?.replace(/[-_]/g, " ")
      .replace(/\.[a-z0-9]+$/i, "")
      .trim();

    if (slug && slug.length >= 6) {
      return slug
        .split(" ")
        .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
        .join(" ");
    }

    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "Learning Resource";
  }
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "your",
  "roadmap",
  "transition",
  "learning",
  "resources",
  "guide",
  "course",
  "tutorial",
]);

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalizeTopic = (topic: string): string =>
  topic
    .replace(/\b(learning resources|transition roadmap|upskilling roadmap|career roadmap)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

const tokenize = (input: string): string[] =>
  input
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));

const topicMatchScore = (topicTokens: string[], text: string): number => {
  if (topicTokens.length === 0) return 0.5;
  const corpus = text.toLowerCase();
  let matches = 0;
  for (const token of topicTokens) {
    if (new RegExp(`\\b${escapeRegex(token)}\\b`, "i").test(corpus)) {
      matches += 1;
    }
  }
  return clamp(matches / topicTokens.length, 0, 1);
};

const normalizeRating = (rating: number): number => Math.max(0, Math.min(1, rating / 5));
const normalizeReviewConfidence = (count: number): number => Math.max(0, Math.min(1, Math.log10(count + 1) / 4));

const parsePublishedDate = (value?: string): number => {
  if (!value) return 0.45;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 0.45;

  const ageMs = Date.now() - date.getTime();
  const years = ageMs / (1000 * 60 * 60 * 24 * 365);
  return Math.max(0.1, Math.min(1, 1 - years / 8));
};

const providerFromUrl = (url: string): string => {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host;
  } catch {
    return "unknown";
  }
};

const inferType = (url: string): Resource["type"] => {
  const lower = url.toLowerCase();
  if (lower.includes("youtube.com") || lower.includes("youtu.be")) return "youtube";
  if (
    lower.includes("coursera") ||
    lower.includes("udemy") ||
    lower.includes("edx") ||
    lower.includes("skillshare")
  ) {
    return "course";
  }
  if (lower.includes("blog") || lower.includes("medium.com") || lower.includes("dev.to")) return "blog";
  return "article";
};

const extractRatingMeta = (html: string): { rating: number; ratingCount: number; publishedAt?: string } => {
  const $ = cheerio.load(html);

  let rating = 0;
  let ratingCount = 0;
  let publishedAt: string | undefined;

  $("script[type='application/ld+json']").each((_index, element) => {
    if (rating > 0) return;

    const raw = $(element).contents().text();
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw) as Record<string, unknown> | Array<Record<string, unknown>>;
      const records = Array.isArray(parsed) ? parsed : [parsed];

      for (const record of records) {
        const aggregate = record.aggregateRating as Record<string, unknown> | undefined;
        if (aggregate) {
          const value = Number(aggregate.ratingValue);
          const count = Number(aggregate.ratingCount ?? aggregate.reviewCount ?? 0);
          if (Number.isFinite(value) && value > 0) {
            rating = value;
            ratingCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
            publishedAt =
              (record.datePublished as string | undefined) ||
              (record.dateModified as string | undefined) ||
              publishedAt;
            return;
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD.
    }
  });

  if (!rating) {
    const ratingMeta =
      $("meta[itemprop='ratingValue']").attr("content") ||
      $("meta[property='og:rating']").attr("content") ||
      $("meta[name='rating']").attr("content");
    const ratingCountMeta =
      $("meta[itemprop='ratingCount']").attr("content") ||
      $("meta[itemprop='reviewCount']").attr("content");

    if (ratingMeta) {
      const numericRating = Number(ratingMeta);
      if (Number.isFinite(numericRating) && numericRating > 0) {
        rating = numericRating;
      }
    }

    if (ratingCountMeta) {
      const numericCount = Number(ratingCountMeta);
      if (Number.isFinite(numericCount) && numericCount >= 0) {
        ratingCount = Math.floor(numericCount);
      }
    }
  }

  if (!publishedAt) {
    publishedAt =
      $("meta[property='article:published_time']").attr("content") ||
      $("meta[name='date']").attr("content") ||
      undefined;
  }

  return {
    rating: rating || 4.3,
    ratingCount,
    publishedAt,
  };
};

const scoreCandidate = (candidate: ResourceCandidate): Resource => {
  const normalizedRating = normalizeRating(candidate.rating);
  const reviewConfidence = normalizeReviewConfidence(candidate.ratingCount);
  const trustScore = candidate.trustScore ?? (isTrustedUrl(candidate.url) ? 1 : 0.45);
  const topicScore = clamp(candidate.topicMatchScore ?? candidate.relevanceScore, 0, 1);

  const finalRankScore =
    0.3 * topicScore +
    0.23 * candidate.relevanceScore +
    0.18 * normalizedRating +
    0.08 * reviewConfidence +
    0.1 * candidate.recencyScore +
    0.11 * trustScore;

  const confidenceLabel: Resource["confidenceLabel"] =
    trustScore >= 0.9 && topicScore >= 0.5 && candidate.ratingCount >= 80
      ? "high"
      : topicScore >= 0.38 || candidate.ratingCount >= 40
        ? "medium"
        : "low";

  return resourceSchema.parse({
    ...candidate,
    finalRankScore: clamp(finalRankScore, 0, 1),
    confidenceLabel,
  });
};

const canonicalize = (url: string): string => {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:") {
      parsed.protocol = "https:";
    }
    parsed.hash = "";
    parsed.searchParams.forEach((_value, key) => {
      if (key.startsWith("utm_") || key === "si") parsed.searchParams.delete(key);
    });
    return parsed.toString();
  } catch {
    return url;
  }
};

type SearchResultHit = {
  url: string;
  title: string;
  snippet: string;
};

const searchDuckDuckGo = async (query: string): Promise<SearchResultHit[]> => {
  try {
    const requestUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const response = await fetch(requestUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return [];
    }

    const html = await response.text();
    const $ = cheerio.load(html);
    const trusted: SearchResultHit[] = [];
    const fallback: SearchResultHit[] = [];

    const toDirectUrl = (href: string): string | null => {
      const raw = href.startsWith("//") ? `https:${href}` : href;

      try {
        const parsed = new URL(raw, "https://html.duckduckgo.com");

        if (parsed.hostname.includes("duckduckgo.com")) {
          const redirected = parsed.searchParams.get("uddg");
          if (redirected) {
            return canonicalize(decodeURIComponent(redirected));
          }
        }

        if (!parsed.protocol.startsWith("http")) {
          return null;
        }

        if (parsed.protocol === "http:") {
          parsed.protocol = "https:";
        }

        return canonicalize(parsed.toString());
      } catch {
        return null;
      }
    };

    $("div.result").each((_index, element) => {
      if (trusted.length + fallback.length >= 20) return;
      const anchor = $(element).find("a.result__a").first();
      const href = anchor.attr("href");
      if (!href) return;

      const directUrl = toDirectUrl(href);
      if (!directUrl) return;

      const title = cleanText(anchor.text()) || titleFromUrl(directUrl);
      const snippet =
        cleanText($(element).find(".result__snippet").first().text()) ||
        cleanText($(element).find(".result__extras__url").first().text());
      const hit: SearchResultHit = { url: directUrl, title, snippet };

      if (isTrustedUrl(directUrl)) {
        trusted.push(hit);
        return;
      }

      fallback.push(hit);
    });

    const dedupe = (items: SearchResultHit[]): SearchResultHit[] => {
      const seen = new Set<string>();
      const output: SearchResultHit[] = [];
      items.forEach((item) => {
        const key = canonicalize(item.url);
        if (seen.has(key)) return;
        seen.add(key);
        output.push(item);
      });
      return output;
    };

    const trustedUnique = dedupe(trusted).slice(0, 14);
    if (trustedUnique.length >= 6) {
      return trustedUnique;
    }

    const fallbackUnique = dedupe(fallback).slice(0, 6);
    return [...trustedUnique, ...fallbackUnique];
  } catch {
    return [];
  }
};

const cleanText = (value: string): string =>
  value
    .replace(/\s+/g, " ")
    .replace(/[\u0000-\u001f]/g, "")
    .trim();

const fetchResourceCandidate = async (
  url: string,
  relevanceScore: number,
  topicTokens: string[],
  searchHint?: { title?: string; snippet?: string },
): Promise<ResourceCandidate | null> => {
  if (isSearchListingUrl(url)) {
    return null;
  }

  const searchTopicScore = topicMatchScore(topicTokens, `${searchHint?.title ?? ""} ${searchHint?.snippet ?? ""} ${url}`);

  const fallbackCandidate = (): ResourceCandidate | null => {
    const trusted = isTrustedUrl(url);
    if (!trusted && searchTopicScore < 0.34) {
      return null;
    }

    return {
      title: searchHint?.title ? cleanText(searchHint.title) : titleFromUrl(url),
      url,
      provider: providerFromUrl(url),
      type: inferType(url),
      rating: trusted ? 4.4 : 4.05,
      ratingCount: trusted ? 80 : 18,
      relevanceScore,
      recencyScore: 0.62,
      estimatedHours: inferType(url) === "course" ? 8 : inferType(url) === "youtube" ? 2 : 3,
      trustScore: trusted ? 1 : 0.48,
      topicMatchScore: searchTopicScore,
    };
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      },
      cache: "no-store",
    });

    clearTimeout(timeout);

    if (!response.ok) {
      return fallbackCandidate();
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    const title =
      cleanText($("meta[property='og:title']").attr("content") || $("title").first().text()) ||
      cleanText(searchHint?.title ?? "") ||
      titleFromUrl(url);
    const description = cleanText(
      $("meta[name='description']").attr("content") ||
        $("meta[property='og:description']").attr("content") ||
        $("meta[name='twitter:description']").attr("content") ||
        "",
    );
    const { rating, ratingCount, publishedAt } = extractRatingMeta(html);
    const pageTopicScore = topicMatchScore(
      topicTokens,
      `${title} ${description} ${$("h1, h2").slice(0, 3).text()} ${url}`,
    );
    const mergedTopicScore = Math.max(searchTopicScore, pageTopicScore);

    if (!isTrustedUrl(url) && mergedTopicScore < 0.28) {
      return null;
    }

    return {
      title,
      url,
      provider: providerFromUrl(url),
      type: inferType(url),
      rating,
      ratingCount,
      relevanceScore,
      recencyScore: parsePublishedDate(publishedAt),
      estimatedHours: inferType(url) === "course" ? 12 : inferType(url) === "youtube" ? 2 : 3,
      publishedAt,
      trustScore: isTrustedUrl(url) ? 1 : 0.5,
      topicMatchScore: mergedTopicScore,
    };
  } catch {
    return fallbackCandidate();
  }
};

export const rankResourceCandidates = (candidates: ResourceCandidate[]): Resource[] => {
  const deduped = new Map<string, ResourceCandidate>();

  for (const candidate of candidates) {
    const key = canonicalize(candidate.url);
    const previous = deduped.get(key);
    if (!previous) {
      deduped.set(key, candidate);
      continue;
    }

    const currentStrength = (candidate.topicMatchScore ?? candidate.relevanceScore) + candidate.relevanceScore;
    const previousStrength = (previous.topicMatchScore ?? previous.relevanceScore) + previous.relevanceScore;
    if (currentStrength > previousStrength) {
      deduped.set(key, candidate);
    }
  }

  const scored = [...deduped.values()]
    .map(scoreCandidate)
    .filter((item) => {
      const trusted = isTrustedUrl(item.url);
      const topical = (deduped.get(canonicalize(item.url))?.topicMatchScore ?? item.relevanceScore) >= (trusted ? 0.2 : 0.34);
      if (!topical) return false;
      return trusted || (item.rating >= 4.0 && item.ratingCount >= 20);
    })
    .sort((a, b) => b.finalRankScore - a.finalRankScore);

  return scored;
};

const buildQueries = (topic: string): string[] => [
  `site:coursera.org ${topic}`,
  `site:edx.org ${topic}`,
  `site:youtube.com ${topic}`,
  `site:linkedin.com/learning ${topic}`,
  `site:learn.microsoft.com ${topic} guide`,
  `site:freecodecamp.org ${topic}`,
  `site:developers.google.com ${topic}`,
  `site:github.com ${topic} guide`,
];

type CuratedResourceDefinition = {
  keywords: string[];
  resource: Omit<ResourceCandidate, "relevanceScore" | "recencyScore" | "topicMatchScore">;
};

const curatedTopicResources: CuratedResourceDefinition[] = [
  {
    keywords: ["sql", "analytics", "data", "bi"],
    resource: {
      title: "Google Data Analytics Professional Certificate",
      url: "https://www.coursera.org/professional-certificates/google-data-analytics",
      provider: "coursera.org",
      type: "course",
      rating: 4.7,
      ratingCount: 9000,
      estimatedHours: 10,
      trustScore: 1,
    },
  },
  {
    keywords: ["power", "powerbi", "bi", "dashboard"],
    resource: {
      title: "Power BI Learning Paths",
      url: "https://learn.microsoft.com/en-us/training/powerplatform/power-bi/",
      provider: "learn.microsoft.com",
      type: "article",
      rating: 4.6,
      ratingCount: 1800,
      estimatedHours: 8,
      trustScore: 1,
    },
  },
  {
    keywords: ["tableau", "dashboard", "visualization"],
    resource: {
      title: "Tableau Training and Tutorials",
      url: "https://www.tableau.com/learn/training",
      provider: "tableau.com",
      type: "article",
      rating: 4.6,
      ratingCount: 1600,
      estimatedHours: 6,
      trustScore: 1,
    },
  },
  {
    keywords: ["automation", "workflow", "operations"],
    resource: {
      title: "Zapier Automation Learning Center",
      url: "https://zapier.com/learn/automation/",
      provider: "zapier.com",
      type: "article",
      rating: 4.6,
      ratingCount: 1200,
      estimatedHours: 5,
      trustScore: 1,
    },
  },
  {
    keywords: ["machine", "learning", "ai", "model"],
    resource: {
      title: "Machine Learning Crash Course",
      url: "https://developers.google.com/machine-learning/crash-course",
      provider: "developers.google.com",
      type: "course",
      rating: 4.7,
      ratingCount: 2500,
      estimatedHours: 9,
      trustScore: 1,
    },
  },
  {
    keywords: ["github", "devops", "ci", "pipeline"],
    resource: {
      title: "GitHub Actions Documentation",
      url: "https://docs.github.com/en/actions",
      provider: "github.com",
      type: "article",
      rating: 4.6,
      ratingCount: 1400,
      estimatedHours: 4,
      trustScore: 1,
    },
  },
  {
    keywords: ["ai", "engineer", "llm", "prompt"],
    resource: {
      title: "Prompt Engineering for ChatGPT",
      url: "https://www.coursera.org/learn/prompt-engineering",
      provider: "coursera.org",
      type: "course",
      rating: 4.7,
      ratingCount: 4500,
      estimatedHours: 8,
      trustScore: 1,
    },
  },
  {
    keywords: ["python", "backend", "api"],
    resource: {
      title: "Python 3 Tutorial",
      url: "https://docs.python.org/3/tutorial/",
      provider: "python.org",
      type: "article",
      rating: 4.6,
      ratingCount: 1200,
      estimatedHours: 6,
      trustScore: 1,
    },
  },
];

const fallbackCandidates = (topic: string): ResourceCandidate[] => {
  const normalizedTopic = normalizeTopic(topic);
  const topicTokens = tokenize(normalizedTopic);

  const curatedMatches = curatedTopicResources
    .map((entry) => {
      const keywordScore = entry.keywords.reduce((count, keyword) => {
        return count + (topicTokens.some((token) => token.includes(keyword) || keyword.includes(token)) ? 1 : 0);
      }, 0);
      return { entry, keywordScore };
    })
    .filter((entry) => entry.keywordScore > 0)
    .sort((a, b) => b.keywordScore - a.keywordScore)
    .slice(0, 4)
    .map(({ entry, keywordScore }) => ({
      ...entry.resource,
      relevanceScore: clamp(0.68 + keywordScore * 0.07, 0.68, 0.92),
      recencyScore: 0.72,
      topicMatchScore: clamp(0.6 + keywordScore * 0.12, 0.6, 0.96),
    }));

  const exactFallbackPool: ResourceCandidate[] = [
    {
      title: "AI For Everyone",
      url: "https://www.coursera.org/learn/ai-for-everyone",
      provider: "coursera.org",
      type: "course",
      rating: 4.8,
      ratingCount: 12000,
      relevanceScore: 0.7,
      recencyScore: 0.7,
      estimatedHours: 6,
      trustScore: 1,
      topicMatchScore: topicMatchScore(topicTokens, "ai automation fundamentals"),
    },
    {
      title: "CS50's Introduction to AI with Python",
      url: "https://www.edx.org/learn/artificial-intelligence/harvard-university-cs50-s-introduction-to-artificial-intelligence-with-python",
      provider: "edx.org",
      type: "course",
      rating: 4.8,
      ratingCount: 6200,
      relevanceScore: 0.7,
      recencyScore: 0.68,
      estimatedHours: 12,
      trustScore: 1,
      topicMatchScore: topicMatchScore(topicTokens, "ai engineer python machine learning"),
    },
    {
      title: "TensorFlow Tutorials",
      url: "https://www.tensorflow.org/tutorials",
      provider: "tensorflow.org",
      type: "article",
      rating: 4.6,
      ratingCount: 2200,
      relevanceScore: 0.67,
      recencyScore: 0.7,
      estimatedHours: 8,
      trustScore: 1,
      topicMatchScore: topicMatchScore(topicTokens, "deep learning tensor operations"),
    },
    {
      title: "PyTorch Tutorials",
      url: "https://pytorch.org/tutorials/",
      provider: "pytorch.org",
      type: "article",
      rating: 4.6,
      ratingCount: 2100,
      relevanceScore: 0.67,
      recencyScore: 0.7,
      estimatedHours: 8,
      trustScore: 1,
      topicMatchScore: topicMatchScore(topicTokens, "neural networks pytorch engineering"),
    },
  ];

  return [...curatedMatches, ...exactFallbackPool];
};

export const fallbackResourcesForTopic = (_topic: string): Resource[] => [];

export const scrapeAndRankResources = async (topic: string): Promise<Resource[]> => {
  const normalizedTopic = normalizeTopic(topic);
  const cacheKey = `resources:${normalizedTopic.toLowerCase()}`;
  const cached = cache.get<Resource[]>(cacheKey);
  if (cached) {
    return cached;
  }

  const topicTokens = tokenize(normalizedTopic);
  const queries = buildQueries(normalizedTopic);

  const discoveredByUrl = new Map<string, { relevance: number; title: string; snippet: string }>();
  await Promise.all(
    queries.map(async (query, queryIndex) => {
      const results = await searchDuckDuckGo(query);
      const baseWeight = 1 - queryIndex * 0.08;

      results.forEach((hit, index) => {
        const hitMatch = topicMatchScore(topicTokens, `${hit.title} ${hit.snippet} ${hit.url}`);
        const relevance = clamp(baseWeight * 0.62 + hitMatch * 0.38 - index * 0.03, 0.22, 0.96);
        const key = canonicalize(hit.url);
        const previous = discoveredByUrl.get(key);

        if (!previous || relevance > previous.relevance) {
          discoveredByUrl.set(key, {
            relevance,
            title: hit.title,
            snippet: hit.snippet,
          });
        }
      });
    }),
  );

  const candidatePairs = [...discoveredByUrl.entries()]
    .map(([url, details]) => ({
      url,
      relevance: details.relevance,
      title: details.title,
      snippet: details.snippet,
    }))
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, 28)
    .map((pair) => {
      return {
        relevance: pair.relevance,
        url: pair.url,
        title: pair.title,
        snippet: pair.snippet,
      };
    })
    .filter((pair) => pair.url);

  const candidates = await Promise.all(
    candidatePairs.map((pair) =>
      fetchResourceCandidate(pair.url, pair.relevance, topicTokens, { title: pair.title, snippet: pair.snippet }),
    ),
  );

  const ranked = rankResourceCandidates(candidates.filter((item): item is ResourceCandidate => Boolean(item))).slice(0, 12);

  if (ranked.length === 0) {
    cache.set(cacheKey, []);
    return [];
  }

  cache.set(cacheKey, ranked);
  return ranked;
};
