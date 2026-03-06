import { AnalyzeForm } from "@/components/ui/AnalyzeForm";
import { StepBoxes } from "@/components/ui/StepBoxes";

export default function HomePage() {
  return (
    <main className="landing-page figma-shell">
      <section className="hero-section">
        <div className="hero-content figma-hero-content">
          <div className="hero-sparkle" aria-hidden>
            <svg viewBox="0 0 24 24" width="24" height="24">
              <path
                d="M12 2l1.6 4.4L18 8l-4.4 1.6L12 14l-1.6-4.4L6 8l4.4-1.6L12 2zm6 10l.9 2.4L21 15l-2.1.6L18 18l-.9-2.4L15 15l2.1-.6L18 12zM6 14l1.1 3L10 18l-2.9 1L6 22l-1.1-3L2 18l2.9-1L6 14z"
                fill="currentColor"
              />
            </svg>
          </div>
          <h1>AI Career Futureproof</h1>
          <p>Discover how AI-resistant your career is and find your path forward</p>
        </div>
      </section>

      <StepBoxes />
      <AnalyzeForm />
    </main>
  );
}
