const extractJsonCandidate = (raw: string): string => {
  const trimmed = raw.trim();

  if (trimmed.startsWith("```") && trimmed.includes("```")) {
    const lines = trimmed.split("\n");
    const firstFence = lines.findIndex((line) => line.trim().startsWith("```"));
    const lastFence = lines.length - 1 - [...lines].reverse().findIndex((line) => line.trim().startsWith("```"));

    if (firstFence >= 0 && lastFence > firstFence) {
      return lines.slice(firstFence + 1, lastFence).join("\n").trim();
    }
  }

  return trimmed;
};

const parseJsonStrict = <T>(raw: string): T => {
  const direct = extractJsonCandidate(raw);

  try {
    return JSON.parse(direct) as T;
  } catch {
    const start = direct.indexOf("{");
    const end = direct.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(direct.slice(start, end + 1)) as T;
    }
    throw new Error("Model response was not valid JSON.");
  }
};

const extractTextFromGemini = (payload: unknown): string => {
  const root = payload as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const text = root.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? "")
    .join("\n")
    .trim();

  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  return text;
};

export const hasGeminiKey = (): boolean => Boolean(process.env.GEMINI_API_KEY);

const unique = (items: string[]): string[] => {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    output.push(trimmed);
  }
  return output;
};

const modelCandidates = (): string[] =>
  unique([
    process.env.GEMINI_MODEL ?? "",
    process.env.GEMINI_TEXT_MODEL ?? "",
    "gemini-flash-lite-latest",
    "gemini-2.5-flash-lite",
    "gemini-flash-latest",
  ]);

const isRetryableStatus = (status: number): boolean => [404, 408, 409, 425, 429, 500, 502, 503, 504].includes(status);

const delay = async (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export const generateGeminiJson = async <T>(params: {
  systemPrompt: string;
  userPayload: unknown;
  temperature?: number;
}): Promise<T> => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing.");
  }

  const models = modelCandidates();
  const requestBody = JSON.stringify({
    generationConfig: {
      temperature: params.temperature ?? 0.25,
      responseMimeType: "application/json",
    },
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `${params.systemPrompt}\n\nInput:\n${JSON.stringify(params.userPayload)}`,
          },
        ],
      },
    ],
  });

  const failures: string[] = [];

  for (const model of models) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: requestBody,
        },
      );

      if (response.ok) {
        const payload = (await response.json()) as unknown;
        const text = extractTextFromGemini(payload);
        return parseJsonStrict<T>(text);
      }

      const errorText = await response.text();
      failures.push(`model=${model} attempt=${attempt} status=${response.status}`);

      if (!isRetryableStatus(response.status)) {
        throw new Error(`Gemini API request failed (${response.status}): ${errorText}`);
      }

      if (attempt < 2) {
        const waitMs = response.status === 429 ? 1200 : 400;
        await delay(waitMs);
        continue;
      }
      break;
    }
  }

  throw new Error(`Gemini API request failed after model fallback: ${failures.join("; ")}`);
};
