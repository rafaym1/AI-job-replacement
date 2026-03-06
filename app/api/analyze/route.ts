import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { cleanupTerminalAnalysisJobs, createAnalysisJob } from "@/lib/analysisJobs";
import { ensureAnalysisTable } from "@/lib/db";
import { extractResumeText } from "@/lib/profile/extractResume";
import { normalizeProfileUrl } from "@/lib/profile/extractUrl";
import { analyzeJsonRequestSchema } from "@/lib/schemas";

export const runtime = "nodejs";

const parseConsent = (value: unknown): boolean => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    return value === "true" || value === "on" || value === "1";
  }
  return false;
};

const optionalText = (value: unknown): string | undefined => {
  const normalized = String(value ?? "").trim();
  return normalized.length > 0 ? normalized : undefined;
};

export async function POST(request: NextRequest) {
  try {
    await ensureAnalysisTable();
    await cleanupTerminalAnalysisJobs();

    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const mode = String(formData.get("mode") ?? "");
      const consent = parseConsent(formData.get("consent"));
      const pastedSummary = optionalText(formData.get("pastedSummary"));

      if (!consent) {
        return NextResponse.json({ error: "Consent is required before analysis." }, { status: 400 });
      }

      if (mode === "resume") {
        const file = formData.get("resumeFile");
        if (!(file instanceof File)) {
          return NextResponse.json({ error: "Please upload your Resume/CV." }, { status: 400 });
        }

        const extracted = await extractResumeText(file);
        const job = await createAnalysisJob("resume", {
          sourceType: "resume",
          extractedText: extracted.text,
          detectedType: extracted.detectedType,
          fileName: file.name,
          pastedSummary,
        });

        return NextResponse.json(job, { status: 202 });
      }

      if (mode === "url") {
        const rawUrl = optionalText(formData.get("profileUrl"));
        if (!rawUrl) {
          return NextResponse.json({ error: "Missing profile URL." }, { status: 400 });
        }

        const job = await createAnalysisJob("url", {
          sourceType: "url",
          profileUrl: normalizeProfileUrl(rawUrl),
          pastedSummary,
        });

        return NextResponse.json(job, { status: 202 });
      }

      return NextResponse.json({ error: "Unsupported input mode." }, { status: 400 });
    }

    const body = analyzeJsonRequestSchema.parse(await request.json());
    if (!body.consent) {
      return NextResponse.json({ error: "Consent is required before analysis." }, { status: 400 });
    }

    if (body.profileUrl) {
      const job = await createAnalysisJob("url", {
        sourceType: "url",
        profileUrl: normalizeProfileUrl(body.profileUrl),
        pastedSummary: body.pastedSummary,
      });

      return NextResponse.json(job, { status: 202 });
    }

    if (!body.pastedSummary) {
      return NextResponse.json({ error: "Provide profileUrl or pastedSummary." }, { status: 400 });
    }

    const job = await createAnalysisJob("manual", {
      sourceType: "manual",
      pastedSummary: body.pastedSummary,
    });

    return NextResponse.json(job, { status: 202 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid analysis request payload." }, { status: 400 });
    }

    if (error instanceof Error) {
      if (
        error.message.includes("Please upload your Resume/CV.") ||
        error.message.includes("Resume exceeds") ||
        error.message.includes("Unsupported CV format") ||
        error.message.includes("extract enough readable text")
      ) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      if (
        error.message.includes("Invalid profile URL") ||
        error.message.includes("public profile URL") ||
        error.message.includes("http://") ||
        error.message.includes("https://")
      ) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    }

    return NextResponse.json({ error: "Unable to create an analysis job right now. Please try again." }, { status: 500 });
  }
}
