"use client";

import { useEffect, useMemo, useState } from "react";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

import type { CareerPath, RoadmapStep } from "@/lib/schemas";

type Props = {
  paths: CareerPath[];
  onSelectedPathChange?: (path: CareerPath) => void;
};

const phaseLabel = (index: number): string => `Phase ${index + 1}`;

const durationLabel = (weeks: number): string => {
  const months = Math.max(1, Math.round(weeks / 4));
  return `${months} Month${months > 1 ? "s" : ""}`;
};

const currencyBand = (path: CareerPath): string => {
  const low = Math.round((65 + path.fitScore * 0.52 + Math.max(0, 12 - path.transitionMonths) * 0.8) / 5) * 5;
  const high = low + 50;
  return `$${low}k - $${high}k`;
};

const growthBand = (path: CareerPath): number => {
  const growth = 10 + Math.round(path.fitScore * 0.26) + Math.max(0, 12 - path.transitionMonths);
  return Math.max(8, Math.min(42, growth));
};

const extractKeySkills = (path: CareerPath): string[] => {
  const fromSteps = path.steps
    .map((step) => step.title.replace(/\(.+\)/g, "").trim())
    .filter(Boolean)
    .map((title) => title.split(/\s+/).slice(0, 2).join(" "));
  const fromTitle = path.title.split(/\s+/).slice(0, 2).join(" ");
  const candidateSkills = [...fromSteps, fromTitle, "Communication", "Strategy"];
  return Array.from(new Set(candidateSkills)).slice(0, 4);
};

const toSentenceTail = (value: string): string => {
  const cleaned = value.replace(/\s+/g, " ").trim().replace(/[.]+$/, "");
  if (!cleaned) return "";
  return cleaned.charAt(0).toLowerCase() + cleaned.slice(1);
};

const detailItems = (pathTitle: string, step: RoadmapStep, index: number): string[] =>
  Array.from(
    new Set([
      index === 0
        ? `To become ${pathTitle}, start by ${toSentenceTail(step.why)}.`
        : `Then ${toSentenceTail(step.why)}.`,
      `Build proof by delivering: ${step.deliverable}`,
      `Execution window: ${durationLabel(step.durationWeeks)}`,
    ]),
  ).slice(0, 3);

export const CareerSpatialCompression = ({ paths, onSelectedPathChange }: Props) => {
  const [selectedPathId, setSelectedPathId] = useState<string | null>(paths[0]?.id ?? null);
  const [openPathId, setOpenPathId] = useState<string | null>(null);
  const reducedMotion = useReducedMotion() ?? false;

  const selectedPath = useMemo(() => paths.find((path) => path.id === selectedPathId) ?? paths[0], [paths, selectedPathId]);
  const openPath = useMemo(() => paths.find((path) => path.id === openPathId), [openPathId, paths]);

  useEffect(() => {
    if (paths[0] && !selectedPathId) {
      setSelectedPathId(paths[0].id);
      if (onSelectedPathChange) {
        onSelectedPathChange(paths[0]);
      }
    }
  }, [onSelectedPathChange, paths, selectedPathId]);

  useEffect(() => {
    if (selectedPath && onSelectedPathChange) {
      onSelectedPathChange(selectedPath);
    }
  }, [onSelectedPathChange, selectedPath]);

  useEffect(() => {
    if (!openPath) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenPathId(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openPath]);

  const yearStart = new Date().getFullYear();
  const yearEnd = yearStart + 6;

  if (paths.length === 0) {
    return null;
  }

  return (
    <div className="career-compression-wrap alt-careers-wrap">
      <div className="alt-career-grid" role="region" aria-label="Alternative career path explorer">
        {paths.map((path, index) => {
          const isSelected = selectedPath?.id === path.id;
          const skills = extractKeySkills(path);

          return (
            <article key={path.id} className={`alt-career-card alt-accent-${index % 4} ${isSelected ? "is-selected" : ""}`}>
              <div className="alt-career-card-head">
                <h3>{path.title}</h3>
                <span>{path.fitScore}% AI-Safe</span>
              </div>

              <p>{path.whyFit}</p>

              <div className="alt-career-meta">
                <div>
                  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden>
                    <path d="M3 12.5 7.2 8.3l2.8 2.8 5-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M12.5 6h2.5v2.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>
                    Growth: +{growthBand(path)}% ({yearStart}-{yearEnd})
                  </span>
                </div>

                <div>
                  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden>
                    <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M10 6.2v7.6M7.4 8.4c0-1.1 1.1-2 2.6-2s2.6.9 2.6 2-1.1 1.9-2.6 1.9S7.4 11 7.4 12c0 1 1.1 1.8 2.6 1.8s2.6-.8 2.6-1.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                  </svg>
                  <span>Salary: {currencyBand(path)}</span>
                </div>
              </div>

              <div className="alt-career-skills">
                <small>Key Skills</small>
                <div>
                  {skills.map((skill) => (
                    <span key={`${path.id}-${skill}`}>{skill}</span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="alt-career-cta"
                onClick={() => {
                  setSelectedPathId(path.id);
                  setOpenPathId(path.id);
                  if (onSelectedPathChange) {
                    onSelectedPathChange(path);
                  }
                }}
              >
                Click to see transition roadmap -&gt;
              </button>
            </article>
          );
        })}
      </div>

      <AnimatePresence>
        {openPath ? (
          <motion.div
            className="alt-career-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.08 : 0.2 }}
            onClick={() => setOpenPathId(null)}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-label={`${openPath.title} transition roadmap`}
              className="alt-career-modal"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: reducedMotion ? 0.08 : 0.24, ease: [0.2, 0.9, 0.2, 1] }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="alt-career-modal-head">
                <div>
                  <h3>{openPath.title}</h3>
                  <p>{openPath.whyFit}</p>
                </div>
                <button type="button" aria-label="Close transition roadmap" onClick={() => setOpenPathId(null)}>
                  x
                </button>
              </div>

              <button type="button" className="alt-career-hide-btn" onClick={() => setOpenPathId(null)}>
                Hide Transition Roadmap
              </button>

              <div className="alt-roadmap-list">
                {openPath.steps.map((step, index) => (
                  <article key={step.id} className="alt-roadmap-step">
                    <div className="alt-roadmap-step-head">
                      <div>
                        <h4>{step.title}</h4>
                        <p>
                          <svg viewBox="0 0 20 20" width="13" height="13" fill="none" aria-hidden>
                            <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.4" />
                            <path d="M10 6.2v3.9l2.5 1.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          {durationLabel(step.durationWeeks)}
                        </p>
                      </div>
                      <span>{phaseLabel(index)}</span>
                    </div>

                    <div className="alt-roadmap-step-grid">
                      <div>
                        <h5>Steps</h5>
                        <ul>
                          {detailItems(openPath.title, step, index).map((item) => (
                            <li key={`${step.id}-${item}`}>
                              <svg viewBox="0 0 20 20" width="13" height="13" fill="none" aria-hidden>
                                <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5" />
                                <path d="m6.5 10.2 2.2 2.2 4.8-4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                    </div>
                  </article>
                ))}
              </div>
            </motion.section>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};
