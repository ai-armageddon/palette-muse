import { NextResponse } from "next/server";

export const runtime = "nodejs";

const MIN_PALETTE_SIZE = 3;
const MAX_PALETTE_SIZE = 8;

const SYSTEM_PROMPT = `You are a helpful color palette designer. Return JSON only with keys name, description, colors.
Colors must be an array of uppercase hex codes like #A1B2C3. Description is 1 short sentence.`;

const DEFAULT_MODEL_CANDIDATES = [
  "llama-3.3-70b-versatile",
  "llama-3.1-70b-versatile",
  "mixtral-8x7b-32768",
];

type PalettePayload = {
  name?: string;
  description?: string;
  colors?: string[];
};

const normalizeHex = (value: string) => {
  const clean = value.trim().replace(/^#/, "");
  if (clean.length === 3 && /^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean
      .split("")
      .map((char) => `${char}${char}`)
      .join("")
      .toUpperCase()}`;
  }
  return `#${clean.toUpperCase()}`;
};

const extractJsonLike = (content: string) => {
  const trimmed = content.trim();
  if (!trimmed) return "";

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && firstBrace < lastBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return trimmed;
};

const parsePalettePayload = (
  content: string,
  expectedCount: number
): PalettePayload | null => {
  const jsonLike = extractJsonLike(content);
  if (!jsonLike) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonLike);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object") return null;
  const value = parsed as PalettePayload;
  if (!Array.isArray(value.colors)) return null;

  const colors = value.colors
    .map((entry) => (typeof entry === "string" ? entry : ""))
    .filter((entry) => /^#?[0-9a-fA-F]{6}$/.test(entry.trim()) || /^#?[0-9a-fA-F]{3}$/.test(entry.trim()))
    .map((entry) => normalizeHex(entry));

  if (colors.length < expectedCount) return null;

  return {
    name: typeof value.name === "string" ? value.name : "Generated Palette",
    description:
      typeof value.description === "string"
        ? value.description
        : "An AI-generated palette from your prompt.",
    colors: colors.slice(0, expectedCount),
  };
};

export async function POST(request: Request) {
  try {
    const { prompt, locked, colorCount, beautyMode } = (await request.json()) as {
      prompt: string;
      locked?: string[];
      colorCount?: number;
      beautyMode?: boolean;
    };

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
    }

    if (!process.env.GROQ_API_KEY) {
      return NextResponse.json(
        { error: "Missing GROQ_API_KEY" },
        { status: 500 }
      );
    }

    const lockedColors = Array.isArray(locked) ? locked.filter(Boolean) : [];
    const requestedCount = typeof colorCount === "number" ? colorCount : 5;

    const clampedCount = Math.min(Math.max(Math.floor(requestedCount), 3), 8);
    const beautyInstruction = beautyMode
      ? "\nStyle constraints: use a complementary + split-complementary harmony. Colors must feel polished, distinct, and high-contrast enough for UI usage. Avoid muddy or low-energy palettes unless explicitly requested."
      : "";

    const userPrompt = `Prompt: ${prompt}\nGenerate exactly ${clampedCount} colors.\nLocked colors (must remain unchanged if present): ${
      lockedColors.length ? lockedColors.join(", ") : "none"
    }${beautyInstruction}\nReturn JSON only with keys: name, description, colors.`;

    const configuredModel = process.env.GROQ_MODEL?.trim();
    const modelCandidates = Array.from(
      new Set(
        [configuredModel, ...DEFAULT_MODEL_CANDIDATES].filter(
          (entry): entry is string => Boolean(entry)
        )
      )
    );

    const attemptErrors: string[] = [];

    for (const model of modelCandidates) {
      const payload = {
        model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
      };

      let response: Response;
      try {
        response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          },
          body: JSON.stringify(payload),
        });
      } catch {
        attemptErrors.push(`${model}: network request failed`);
        continue;
      }

      if (!response.ok) {
        const errorText = await response.text();
        attemptErrors.push(`${model}: ${response.status} ${errorText.slice(0, 180)}`);
        continue;
      }

      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content ?? "";
      const parsed = parsePalettePayload(content, clampedCount);

      if (!parsed) {
        attemptErrors.push(`${model}: invalid JSON payload from model`);
        continue;
      }

      return NextResponse.json(parsed);
    }

    return NextResponse.json(
      {
        error: "Groq generation failed for all model candidates.",
        details: attemptErrors.join(" | "),
      },
      { status: 502 }
    );
  } catch {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
