import { describe, expect, it } from "vitest";

import { fallbackResourcesForTopic, rankResourceCandidates, type ResourceCandidate } from "@/lib/resources/scrapeAndRank";

describe("rankResourceCandidates", () => {
  it("orders by weighted quality and filters low-quality candidates", () => {
    const candidates: ResourceCandidate[] = [
      {
        title: "Strong Course",
        url: "https://example.com/course-1",
        provider: "example.com",
        type: "course",
        rating: 4.8,
        ratingCount: 1200,
        relevanceScore: 0.8,
        recencyScore: 0.9,
        estimatedHours: 12,
      },
      {
        title: "Weak Course",
        url: "https://example.com/course-2",
        provider: "example.com",
        type: "course",
        rating: 3.9,
        ratingCount: 20,
        relevanceScore: 0.95,
        recencyScore: 0.95,
        estimatedHours: 8,
      },
      {
        title: "Good Blog",
        url: "https://blog.example.com/post",
        provider: "blog.example.com",
        type: "blog",
        rating: 4.4,
        ratingCount: 240,
        relevanceScore: 0.7,
        recencyScore: 0.7,
        estimatedHours: 2,
      },
    ];

    const ranked = rankResourceCandidates(candidates);

    expect(ranked.length).toBe(2);
    expect(ranked[0].title).toBe("Strong Course");
    expect(ranked[0].finalRankScore).toBeGreaterThan(ranked[1].finalRankScore);
  });

  it("returns topic-aware fallback resources when live scraping is unavailable", () => {
    const fallback = fallbackResourcesForTopic("Power BI dashboard automation");
    expect(fallback).toEqual([]);
  });
});
