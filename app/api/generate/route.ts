import { NextResponse } from "next/server";

export const runtime = "nodejs";

const SYSTEM_PROMPT = `You are a helpful color palette designer. Return JSON only with keys name, description, colors.
Colors must be an array of exactly 5 hex codes in uppercase like #A1B2C3. Description is 1 short sentence.`;

export async function POST(request: Request) {
  try {
    const { prompt, locked } = (await request.json()) as {
      prompt: string;
      locked?: string[];
    };

    if (!process.env.GROQ_API_KEY) {
      return NextResponse.json(
        { error: "Missing GROQ_API_KEY" },
        { status: 500 }
      );
    }

    const lockedColors = Array.isArray(locked) ? locked.filter(Boolean) : [];

    const userPrompt = `Prompt: ${prompt}\nLocked colors (must remain unchanged if present): ${
      lockedColors.length ? lockedColors.join(", ") : "none"
    }\nReturn JSON only.`;

    const payload = {
      model: "llama-3.1-70b-versatile",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.7,
    };

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json(
        { error: "Groq API error", details: errorText },
        { status: 500 }
      );
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content ?? "";

    let parsed: { name: string; description: string; colors: string[] } | null = null;
    try {
      parsed = JSON.parse(content);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON from model", raw: content },
        { status: 500 }
      );
    }

    return NextResponse.json(parsed);
  } catch (error) {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
