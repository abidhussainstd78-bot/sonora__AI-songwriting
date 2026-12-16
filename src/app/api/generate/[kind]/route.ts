import { NextResponse } from "next/server";
import { z } from "zod";
import {
  generateLyrics,
  generateMusicPrompt,
  AiProviderError,
} from "@/lib/ai/provider";
import {
  completionResultSchema,
  lyricsInputSchema,
  musicPromptInputSchema,
  reservationResultSchema,
} from "@/lib/validation";
import { createSupabaseServerClient, hasSupabaseConfig } from "@/lib/supabase/server";

export const maxDuration = 60;

const requestIdSchema = z.string().uuid();

type RouteContext = {
  params: Promise<{ kind: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  if (!hasSupabaseConfig()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const { kind } = await context.params;
  if (kind !== "lyrics" && kind !== "music-prompt") {
    return NextResponse.json({ error: "Unknown generation type." }, { status: 404 });
  }

  const requestId = requestIdSchema.safeParse(request.headers.get("Idempotency-Key"));
  if (!requestId.success) {
    return NextResponse.json({ error: "A valid Idempotency-Key is required." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    return NextResponse.json({ error: "Please sign in before generating content." }, { status: 401 });
  }

  let inputData: z.infer<typeof lyricsInputSchema> | z.infer<typeof musicPromptInputSchema>;
  try {
    const body: unknown = await request.json();
    const parsed =
      kind === "lyrics"
        ? lyricsInputSchema.safeParse(body)
        : musicPromptInputSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please check the form fields and try again.", details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    inputData = parsed.data;
  } catch {
    return NextResponse.json({ error: "The request body must be valid JSON." }, { status: 400 });
  }

  const cost = kind === "lyrics" ? 5 : 2;
  const { data: reserveData, error: reserveError } = await supabase.rpc(
    "reserve_generation",
    { p_reservation_id: requestId.data, p_cost: cost },
  );

  if (reserveError) {
    console.error("Could not reserve generation credits:", reserveError.message);
    return NextResponse.json({ error: "Could not reserve credits. Please retry." }, { status: 500 });
  }

  const reserveResult = reservationResultSchema.safeParse(reserveData);
  if (!reserveResult.success) {
    console.error("Unexpected credit reservation response:", reserveResult.error.message);
    return NextResponse.json({ error: "Could not reserve credits. Please retry." }, { status: 500 });
  }

  if (!reserveResult.data.ok) {
    if (reserveResult.data.reason === "insufficient") {
      return NextResponse.json(
        { error: "You do not have enough credits for this generation.", credits: reserveResult.data.credits },
        { status: 402 },
      );
    }
    return NextResponse.json(
      { error: "This request has already been submitted. Please refresh and try again." },
      { status: 409 },
    );
  }

  try {
    const content =
      kind === "lyrics"
        ? await generateLyrics(lyricsInputSchema.parse(inputData))
        : await generateMusicPrompt(musicPromptInputSchema.parse(inputData));
    const { data: completionData, error: completionError } = await supabase.rpc(
      "complete_generation",
      {
        p_reservation_id: requestId.data,
        p_type: kind === "lyrics" ? "lyrics" : "music_prompt",
        p_input_data: inputData,
        p_generated_content: content,
      },
    );

    if (completionError) {
      console.error("Could not save completed generation:", completionError.message);
      throw new Error("The generated content could not be saved. No credits were charged.");
    }

    const completionResult = completionResultSchema.safeParse(completionData);
    if (!completionResult.success || !completionResult.data.ok) {
      throw new Error("The generated content could not be saved. No credits were charged.");
    }

    return NextResponse.json({
      generation: {
        id: completionResult.data.generation_id,
        type: kind === "lyrics" ? "lyrics" : "music_prompt",
        input_data: inputData,
        generated_content: content,
        credits_used: cost,
        created_at: new Date().toISOString(),
      },
      credits: completionResult.data.credits,
    });
  } catch (error) {
    const { error: releaseError } = await supabase.rpc("release_generation", {
      p_reservation_id: requestId.data,
    });
    if (releaseError) {
      console.error("Could not release failed generation reservation:", releaseError.message);
    }

    if (error instanceof AiProviderError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const message =
      error instanceof Error ? error.message : "The generation failed unexpectedly. Please retry.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
