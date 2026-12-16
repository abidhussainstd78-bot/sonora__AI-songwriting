import type { LyricsInput, MusicPromptInput } from "@/lib/validation";
import { z } from "zod";

export class AiProviderError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}

const geminiResponseSchema = z.object({
  candidates: z.array(
    z.object({
      content: z.object({
        parts: z.array(z.object({ text: z.string().optional() })).optional(),
      }).optional(),
    }),
  ).optional(),
  error: z.object({ message: z.string().optional() }).optional(),
}).passthrough();

async function askGemini(system: string, prompt: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AiProviderError(
      "AI generation is not configured. Add the GEMINI_API_KEY server environment variable.",
      503,
    );
  }

  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  let response: Response;

  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.85,
          maxOutputTokens: 1000,
        },
      }),
      signal: AbortSignal.timeout(60_000),
      cache: "no-store",
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AiProviderError("The AI model took too long to respond. Please retry.", 504);
    }

    throw new AiProviderError(
      "Could not reach the AI provider. Check the server configuration and try again.",
      503,
    );
  }

  if (response.status === 429) {
    throw new AiProviderError("The AI model is busy. Please wait a moment and retry.", 429);
  }

  if (!response.ok) {
    throw new AiProviderError(
      `The AI provider returned an error (${response.status}).`,
      502,
    );
  }

  let responseBody: unknown;
  try {
    responseBody = await response.json();
  } catch {
    throw new AiProviderError("The AI provider returned invalid JSON.", 502);
  }

  const parsed = geminiResponseSchema.safeParse(responseBody);
  if (!parsed.success) {
    throw new AiProviderError("The AI provider returned an invalid response.", 502);
  }
  const content = parsed.data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? "")
    .join("")
    .trim();

  if (!content) {
    const providerMessage = parsed.data.error?.message;
    throw new AiProviderError(
      providerMessage ?? "The AI provider returned an empty response.",
      502,
    );
  }

  return content;
}

export function generateLyrics(input: LyricsInput) {
  return askGemini(
    "You are an original songwriting assistant. Create fresh lyrics without copying existing songs or imitating a named artist. Follow the requested language, mood, and genre. Return only the lyrics with clear section headings.",
    `Write original song lyrics in ${input.language} about: ${input.topic}\nGenre: ${input.genre}\nMood: ${input.mood}\nStructure the lyrics with Verse 1, Chorus, Verse 2, and Bridge. Make the chorus memorable and keep the language natural.`,
  );
}

export function generateMusicPrompt(input: MusicPromptInput) {
  return askGemini(
    "You are a professional music production prompt writer. Produce one vivid, usable prompt for an AI music generator. Do not mention or imitate specific existing artists or songs. Return only the prompt.",
    `Music idea: ${input.idea}\nGenre: ${input.genre}\nMood: ${input.mood}\nInstruments: ${input.instruments.join(", ")}\nVocal style: ${input.vocalStyle}\nTempo/energy: ${input.tempo}\nWrite a cohesive prompt that describes instrumentation, vocal characteristics (or instrumental arrangement), tempo, production texture, dynamics, and atmosphere.`,
  );
}
