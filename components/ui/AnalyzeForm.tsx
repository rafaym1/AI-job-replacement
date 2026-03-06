"use client";

import { useEffect, useRef, useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";

import type { AnalysisJobResponse, AnalysisJobStatus } from "@/lib/schemas";
import {
  RESUME_UPLOAD_ACCEPT,
  SUPPORTED_RESUME_EXTENSIONS,
  SUPPORTED_RESUME_HELP_TEXT,
  isTextLikeMime,
} from "@/lib/profile/resumeFormats";

const normalizeUrlInput = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  return /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;
};

const formSchema = z
  .object({
    mode: z.enum(["resume", "url"]),
    profileUrl: z.string().optional(),
    pastedSummary: z.string().max(2000).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.mode === "url" && (!value.profileUrl || value.profileUrl.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["profileUrl"],
        message: "Portfolio/LinkedIn URL is required.",
      });
    }

    if (value.mode === "url" && value.profileUrl) {
      try {
        new URL(normalizeUrlInput(value.profileUrl));
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["profileUrl"],
          message: "Enter a valid URL.",
        });
      }
    }
  });

type FormValues = z.infer<typeof formSchema>;
type ClientJobState = "idle" | AnalysisJobStatus;

type AnalyzeApiPayload = Partial<AnalysisJobResponse> & {
  error?: string;
  message?: string;
};

const readJsonResponse = async <T,>(response: Response): Promise<T> => {
  const text = await response.text();
  return text ? (JSON.parse(text) as T) : ({} as T);
};

const postAnalyzeRequest = (
  body: FormData,
  onUploadProgress?: (percentage: number) => void,
): Promise<{ ok: boolean; status: number; payload: AnalyzeApiPayload }> =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/analyze");
    request.responseType = "json";

    if (onUploadProgress) {
      request.upload.onprogress = (event) => {
        if (!event.lengthComputable || event.total <= 0) return;
        const uploadPercent = Math.min(100, Math.max(0, Math.round((event.loaded / event.total) * 100)));
        onUploadProgress(Math.round(uploadPercent * 0.3));
      };
    }

    request.onload = () => {
      let payload: AnalyzeApiPayload = {};
      if (request.response && typeof request.response === "object") {
        payload = request.response as AnalyzeApiPayload;
      } else if (typeof request.responseText === "string" && request.responseText.length > 0) {
        try {
          payload = JSON.parse(request.responseText) as AnalyzeApiPayload;
        } catch {
          payload = {};
        }
      }

      resolve({
        ok: request.status >= 200 && request.status < 300,
        status: request.status,
        payload,
      });
    };

    request.onerror = () => reject(new Error("Request failed"));
    request.onabort = () => reject(new Error("Request was cancelled"));
    request.send(body);
  });

const isSupportedResumeFile = (file: File): boolean => {
  const lower = file.name.toLowerCase();
  const hasSupportedExtension = SUPPORTED_RESUME_EXTENSIONS.some((extension) => lower.endsWith(extension));
  return hasSupportedExtension || isTextLikeMime(file.type);
};

const uploadIcon = (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path d="M12 16V5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M8.5 8.5L12 5L15.5 8.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path
      d="M4 16.5V18C4 19.1 4.9 20 6 20H18C19.1 20 20 19.1 20 18V16.5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

const linkIcon = (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path d="M9.5 14.5L14.5 9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <path
      d="M8.4 7H7C4.8 7 3 8.8 3 11C3 13.2 4.8 15 7 15H8.4"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M15.6 9H17C19.2 9 21 10.8 21 13C21 15.2 19.2 17 17 17H15.6"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

export const AnalyzeForm = () => {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pollTimeoutRef = useRef<number | null>(null);
  const activeJobIdRef = useRef<string | null>(null);

  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [serverError, setServerError] = useState("");
  const [serverQuestions, setServerQuestions] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCreatingJob, setIsCreatingJob] = useState(false);
  const [progressValue, setProgressValue] = useState(0);
  const [progressStage, setProgressStage] = useState("Waiting to start");
  const [jobState, setJobState] = useState<ClientJobState>("idle");

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      mode: "url",
      profileUrl: "",
      pastedSummary: "",
    },
  });

  const mode = watch("mode");

  const clearPolling = () => {
    if (pollTimeoutRef.current !== null) {
      window.clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearPolling();
    };
  }, []);

  const applyJobPayload = (payload: AnalyzeApiPayload) => {
    if (payload.status) {
      setJobState(payload.status);
    }
    if (typeof payload.progress === "number") {
      setProgressValue(payload.progress);
    }
    if (payload.stage) {
      setProgressStage(payload.stage);
    }
  };

  const failJob = (message: string) => {
    clearPolling();
    activeJobIdRef.current = null;
    setJobState("failed");
    setProgressValue(100);
    setProgressStage("Failed");
    setIsCreatingJob(false);
    setIsSubmitting(false);
    setServerError(message);
  };

  const pollJob = async (jobId: string) => {
    try {
      const response = await fetch(`/api/analyze/${encodeURIComponent(jobId)}`, {
        cache: "no-store",
      });
      const payload = await readJsonResponse<AnalyzeApiPayload>(response);

      if (!response.ok) {
        failJob(payload.error ?? "Unable to track analysis progress right now. Please try again.");
        return;
      }

      if (activeJobIdRef.current !== jobId) {
        return;
      }

      applyJobPayload(payload);

      if (payload.status === "completed" && payload.analysisId) {
        clearPolling();
        activeJobIdRef.current = null;
        setIsCreatingJob(false);
        setIsSubmitting(false);
        router.push(`/results/${payload.analysisId}`);
        return;
      }

      if (payload.status === "needs_more_info") {
        clearPolling();
        activeJobIdRef.current = null;
        setIsCreatingJob(false);
        setIsSubmitting(false);
        setServerError(payload.message ?? "More information is needed before analysis can continue.");
        setServerQuestions(payload.suggestedQuestions ?? []);
        return;
      }

      if (payload.status === "failed") {
        failJob(payload.error ?? "Analysis failed. Please try again.");
        return;
      }

      pollTimeoutRef.current = window.setTimeout(() => {
        void pollJob(jobId);
      }, 500);
    } catch {
      failJob("Unable to track analysis progress right now. Please try again.");
    }
  };

  const startAnalysisRun = (jobId: string) => {
    void fetch(`/api/analyze/${encodeURIComponent(jobId)}/run`, {
      method: "POST",
      cache: "no-store",
    })
      .then(async (response) => {
        if (response.ok) {
          return;
        }

        const payload = await readJsonResponse<AnalyzeApiPayload>(response);
        throw new Error(payload.error ?? "Analysis could not be started.");
      })
      .catch((error) => {
        if (activeJobIdRef.current === jobId) {
          failJob(error instanceof Error ? error.message : "Analysis could not be started.");
        }
      });
  };

  const submitLabel = isSubmitting
    ? isCreatingJob && mode === "resume"
      ? `Uploading ${progressValue}%...`
      : "Analyzing..."
    : "Analyze My Career";

  const onSubmit = handleSubmit(async (values) => {
    setServerError("");
    setServerQuestions([]);
    clearPolling();
    activeJobIdRef.current = null;

    if (values.mode === "resume" && (!resumeFile || !isSupportedResumeFile(resumeFile))) {
      setServerError("Please upload your Resume/CV.");
      return;
    }

    setIsSubmitting(true);
    setIsCreatingJob(true);
    setJobState("queued");
    setProgressValue(0);
    setProgressStage(values.mode === "resume" ? "Uploading resume" : "Creating analysis job");

    try {
      const body = new FormData();
      body.set("mode", values.mode);
      body.set("consent", "true");
      body.set("pastedSummary", values.pastedSummary ?? "");

      if (values.mode === "resume" && resumeFile) {
        body.set("resumeFile", resumeFile);
      }

      if (values.mode === "url") {
        body.set("profileUrl", normalizeUrlInput(values.profileUrl ?? ""));
      }

      const response = await postAnalyzeRequest(body, values.mode === "resume" ? setProgressValue : undefined);
      const payload = response.payload;

      if (!response.ok) {
        failJob(payload.error ?? payload.message ?? "Analysis failed. Please try again.");
        return;
      }

      if (!payload.jobId) {
        failJob("Analysis job was created without a job ID.");
        return;
      }

      applyJobPayload(payload);
      activeJobIdRef.current = payload.jobId;
      setIsCreatingJob(false);
      startAnalysisRun(payload.jobId);
      void pollJob(payload.jobId);
    } catch {
      failJob("Request failed. Check your connection and try again.");
    }
  });

  const progressLabel =
    jobState === "idle"
      ? mode === "resume"
        ? resumeFile
          ? "Ready to analyze"
          : "Waiting for a resume"
        : "Waiting for a URL"
      : progressStage;

  return (
    <motion.form className="analysis-form" onSubmit={onSubmit} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <h2 className="input-title">Choose Your Input Method</h2>

      <div className="input-split-wrap">
        <button
          type="button"
          className={`method-card ${mode === "resume" ? "active resume" : ""}`}
          onClick={() => {
            setValue("mode", "resume", { shouldValidate: true });
            setServerError("");
            if (!isSubmitting) {
              setJobState("idle");
              setProgressValue(0);
              setProgressStage("Waiting to start");
            }
            fileInputRef.current?.click();
          }}
        >
          <span className="method-icon">{uploadIcon}</span>
          <strong>Upload Resume</strong>
          <span>{SUPPORTED_RESUME_HELP_TEXT}</span>
          <input
            ref={fileInputRef}
            className="resume-upload-input"
            type="file"
            accept={RESUME_UPLOAD_ACCEPT}
            onChange={(event) => {
              const nextFile = event.target.files?.[0] ?? null;
              if (!nextFile) {
                setResumeFile(null);
                setJobState("idle");
                setProgressValue(0);
                setProgressStage("Waiting to start");
                return;
              }

              if (!isSupportedResumeFile(nextFile)) {
                setResumeFile(null);
                setJobState("idle");
                setProgressValue(0);
                setProgressStage("Waiting to start");
                setServerError("Please upload your Resume/CV.");
                event.currentTarget.value = "";
                return;
              }

              setServerError("");
              setResumeFile(nextFile);
              setJobState("idle");
              setProgressValue(0);
              setProgressStage("Ready to analyze");
            }}
          />
          {mode === "resume" && resumeFile ? <small className="file-picked">{resumeFile.name}</small> : null}
        </button>

        <span className="or-chip" aria-hidden>
          OR
        </span>

        <button
          type="button"
          className={`method-card ${mode === "url" ? "active link" : ""}`}
          onClick={() => {
            setValue("mode", "url", { shouldValidate: true });
            setServerError("");
            if (!isSubmitting) {
              setJobState("idle");
              setProgressValue(0);
              setProgressStage("Waiting to start");
            }
          }}
        >
          <span className="method-icon">{linkIcon}</span>
          <strong>Paste Portfolio Link</strong>
          <span>LinkedIn, Portfolio, or GitHub URL</span>
          <input
            className="portfolio-input"
            placeholder="LinkedIn, Portfolio, or GitHub URL"
            {...register("profileUrl")}
            onFocus={() => setValue("mode", "url", { shouldValidate: false })}
          />
        </button>
      </div>

      <div className="resume-upload-status" aria-live="polite">
        <div className="resume-upload-status-row">
          <span>Analysis Progress</span>
          <strong>{progressValue}%</strong>
        </div>
        <div className="resume-upload-track" aria-hidden>
          <span style={{ width: `${progressValue}%` }} />
        </div>
        <p className="progress-stage">{progressLabel}</p>
      </div>

      {errors.profileUrl ? <p className="error">{errors.profileUrl.message}</p> : null}

      {serverQuestions.length > 0 ? (
        <textarea
          className="summary-hint-input"
          rows={3}
          placeholder="Add the missing details from the questions below to continue the analysis"
          {...register("pastedSummary")}
        />
      ) : null}

      {serverError ? <p className="error server-error">{serverError}</p> : null}

      {serverQuestions.length > 0 ? (
        <section className="question-hints" aria-label="Suggested profile details">
          <h4>Add these details for stronger analysis:</h4>
          <ul>
            {serverQuestions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <motion.button
        type="submit"
        disabled={isSubmitting}
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.99 }}
        className="analyze-btn"
      >
        {submitLabel}
        <span className="btn-arrow" aria-hidden>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M3 7h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M8.5 3.5L11.9 7l-3.4 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </span>
      </motion.button>

      <p className="privacy-note">Resume text and generated reports are stored in the local app database for retrieval.</p>
    </motion.form>
  );
};
