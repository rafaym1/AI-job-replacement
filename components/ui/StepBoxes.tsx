"use client";

import { motion } from "framer-motion";

const docIcon = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden>
    <rect x="6" y="3.5" width="12" height="17" rx="2.4" stroke="currentColor" strokeWidth="1.7" />
    <path d="M9 9.2h6M9 12.2h6M9 15.2h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const sparkIcon = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden>
    <path d="M12 4l1.4 3.7L17 9l-3.6 1.3L12 14l-1.4-3.7L7 9l3.6-1.3L12 4z" stroke="currentColor" strokeWidth="1.6" />
    <path d="M18 13l.8 2 .2.1L21 16l-2 .7-.7 2-.7-2L16 16l2-.8z" fill="currentColor" />
  </svg>
);

const chartIcon = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden>
    <path d="M6 16l4-4 3 2 5-6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M6 18h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const steps = [
  {
    title: "Step 1",
    body: "Upload your resume or paste portfolio link.",
    icon: docIcon,
  },
  {
    title: "Step 2",
    body: "AI analyzes your skills and career risk.",
    icon: sparkIcon,
  },
  {
    title: "Step 3",
    body: "Get personalized career insights.",
    icon: chartIcon,
  },
];

export const StepBoxes = () => {
  return (
    <div className="step-box-grid" aria-label="How this works">
      {steps.map((step, index) => (
        <motion.article
          key={step.title}
          className="step-box"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 * index, duration: 0.45, ease: "easeOut" }}
        >
          <div className="step-icon" aria-hidden>
            {step.icon}
          </div>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
        </motion.article>
      ))}
    </div>
  );
};
