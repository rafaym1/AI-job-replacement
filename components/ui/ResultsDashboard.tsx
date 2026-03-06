"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { motion } from "framer-motion";

import { CareerSpatialCompression } from "@/components/three/CareerSpatialCompression";
import { type AnalysisReport, type Resource } from "@/lib/schemas";

type Props = {
  report: AnalysisReport;
};

const riskLabel = (score: number): "Low Risk" | "Medium Risk" | "High Risk" => {
  if (score >= 70) return "High Risk";
  if (score >= 40) return "Medium Risk";
  return "Low Risk";
};

const durationLabel = (weeks: number): string => {
  if (weeks >= 8) {
    const months = Math.max(1, Math.round(weeks / 4));
    return `${months} Month${months > 1 ? "s" : ""}`;
  }

  return `${weeks} Weeks`;
};

const phaseLabel = (index: number): string => `Phase ${index + 1}`;

const chunkResources = (items: Resource[], chunks: number): Resource[][] => {
  if (chunks <= 0) return [];
  if (items.length === 0) return Array.from({ length: chunks }, () => []);

  const maxPerChunk = Math.max(2, Math.ceil(items.length / chunks));
  const result: Resource[][] = [];

  for (let i = 0; i < chunks; i += 1) {
    result.push(items.slice(i * maxPerChunk, (i + 1) * maxPerChunk).slice(0, 2));
  }

  return result;
};

export const ResultsDashboard = ({ report }: Props) => {
  const [currentRoleResources, setCurrentRoleResources] = useState<Resource[]>([]);
  const [currentLoading, setCurrentLoading] = useState(false);
  const [currentError, setCurrentError] = useState("");

  const ringStyle = useMemo(() => {
    const degree = Math.round((report.replaceabilityScore / 100) * 360);
    return {
      background: `conic-gradient(from 220deg, #ff6a3d 0deg ${Math.min(degree, 120)}deg, #f5b400 ${Math.min(
        degree,
        230,
      )}deg, #64c466 ${Math.min(degree, 300)}deg, rgba(96, 110, 170, 0.35) ${degree}deg 360deg)`,
    };
  }, [report.replaceabilityScore]);

  const statusCards = useMemo(
    () => [
      {
        kind: "risk",
        icon: "!",
        title: riskLabel(report.replaceabilityScore),
        copy: "Some aspects of your role may be affected",
      },
      {
        kind: "growth",
        icon: "/",
        title: "Growth Opportunity",
        copy: "Focus on uniquely human skills like creativity, empathy and strategic thinking",
      },
      {
        kind: "action",
        icon: "+",
        title: "Action Available",
        copy: "We have prepared personalized upskilling and transition paths below",
      },
    ],
    [report.replaceabilityScore],
  );

  const roadmapResources = useMemo(
    () => chunkResources(currentRoleResources, report.currentRoadmap.length),
    [currentRoleResources, report.currentRoadmap.length],
  );

  useEffect(() => {
    let active = true;

    const loadCurrentResources = async () => {
      setCurrentLoading(true);
      setCurrentError("");

      try {
        const response = await fetch(`/api/resources?analysisId=${encodeURIComponent(report.analysisId)}&pathId=current`, {
          cache: "no-store",
        });
        const payload = (await response.json()) as { items?: Resource[] };
        if (!response.ok) {
          throw new Error("Failed to fetch current role resources.");
        }

        if (active) {
          setCurrentRoleResources(payload.items ?? []);
        }
      } catch {
        if (active) {
          setCurrentRoleResources([]);
          setCurrentError("Unable to load resources right now. Please try again.");
        }
      } finally {
        if (active) {
          setCurrentLoading(false);
        }
      }
    };

    void loadCurrentResources();

    return () => {
      active = false;
    };
  }, [report.analysisId]);

  return (
    <main className="results-shell">
      <Link href="/" className="back-link">
        &lt; Back to Upload
      </Link>

      <section className="analysis-panel">
        <div className="analysis-head">
          <div className="brain-icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
              <path
                d="M8.2 6.2a2.8 2.8 0 015.2 0 2.7 2.7 0 014 2.4c1.4.7 2.2 2.2 1.9 3.8a3.2 3.2 0 01-2.6 2.5 3.3 3.3 0 01-3 3.4h-3.3a3 3 0 01-3-2.7 3.2 3.2 0 01-2.7-3.2c0-.8.3-1.5.8-2.1A3.2 3.2 0 016 6.8c.6-.5 1.4-.7 2.2-.6z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M10 9.2c.7.5 1.1 1.2 1.1 2.1M13.6 8.7c-.8.5-1.3 1.3-1.3 2.3M12 12.6v2.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <h1>AI Replaceability Analysis</h1>
            <p>Based on your skills and experience</p>
          </div>
        </div>

        <div className="analysis-body">
          <div className="score-ring" style={ringStyle}>
            <div className="score-ring-inner">
              <span>{report.replaceabilityScore}%</span>
              <small>Replaceable</small>
            </div>
          </div>

          <div className="signal-stack">
            {statusCards.map((item) => (
              <article key={item.title} className={`signal-card ${item.kind}`}>
                <h3>
                  <span className="signal-icon" aria-hidden>
                    {item.icon}
                  </span>
                  {item.title}
                </h3>
                <p>{item.copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="upskill-section">
        <h2 className="upskill-heading">
          <span className="upskill-icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
              <rect x="2.5" y="4" width="8.5" height="14.5" rx="1.7" stroke="currentColor" strokeWidth="2.2" />
              <rect x="13" y="4" width="8.5" height="14.5" rx="1.7" stroke="currentColor" strokeWidth="2.2" />
              <path d="M12 4.6v13.2" stroke="currentColor" strokeWidth="2.2" />
            </svg>
          </span>
          Upskill Your Current Role
        </h2>

        {report.currentRoadmap.map((step, index) => (
          <motion.article
            key={step.id}
            className="roadmap-card-v2"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: index * 0.05 }}
          >
            <span className="phase-pill">{phaseLabel(index)}</span>

            <div className="roadmap-grid-v2">
              <div>
                <h3>{step.title}</h3>
                <p className="timeline">{durationLabel(step.durationWeeks)}</p>

                <p className="steps-title">Key Steps</p>
                <ul className="key-steps-list">
                  <li>{step.why}</li>
                  <li>{step.deliverable}</li>
                </ul>
              </div>

              <div>
                <p className="steps-title">Top Resources</p>
                <div className="resource-inline-list">
                  {(roadmapResources[index] ?? []).map((resource) => (
                    <a
                      key={`${resource.title}-${resource.provider}`}
                      href={resource.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="resource-inline-item"
                    >
                      <div>
                        <strong>{resource.title}</strong>
                        <p>
                          {resource.provider} | ★ {resource.rating.toFixed(1)} | {Math.max(1, Math.round(resource.estimatedHours ?? 3))} hours
                        </p>
                      </div>
                      <span aria-hidden>-&gt;</span>
                    </a>
                  ))}
                  {(roadmapResources[index] ?? []).length === 0 ? <p className="inline-status">No resources available yet.</p> : null}
                </div>
              </div>
            </div>
          </motion.article>
        ))}

        {currentLoading ? <p className="inline-status">Loading resources...</p> : null}
        {currentError ? <p className="error">{currentError}</p> : null}
      </section>

      <section className="career-path-section" aria-label="Alternative career paths">
        <h2>Explore 4 Alternative Career Paths</h2>
        <CareerSpatialCompression paths={report.alternatePaths} />
      </section>
    </main>
  );
};
