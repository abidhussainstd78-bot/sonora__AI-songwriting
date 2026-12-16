import { z } from "zod";

const genres = [
  "Pop",
  "Rap",
  "Rock",
  "R&B",
  "Hip-Hop",
  "Jazz",
  "Country",
  "Electronic",
] as const;

const moods = [
  "Happy",
  "Sad",
  "Romantic",
  "Energetic",
  "Calm",
  "Dark",
  "Inspirational",
] as const;

export const lyricsInputSchema = z.object({
  topic: z.string().trim().min(5).max(500),
  genre: z.enum(genres),
  mood: z.enum(moods),
  language: z.string().trim().min(2).max(40),
});

export const musicPromptInputSchema = z.object({
  idea: z.string().trim().min(5).max(500),
  genre: z.enum(genres),
  mood: z.enum(moods),
  instruments: z.array(z.string().trim().min(1).max(40)).min(1).max(8),
  vocalStyle: z.enum(["Male", "Female", "Duet", "Instrumental"]),
  tempo: z.enum(["Slow", "Medium", "Fast", "High energy"]),
});

export const reservationResultSchema = z.object({
  ok: z.boolean(),
  reason: z.string().optional(),
  credits: z.number().int().optional(),
});

export const completionResultSchema = z.object({
  ok: z.boolean(),
  reason: z.string().optional(),
  credits: z.number().int().optional(),
  generation_id: z.string().uuid().optional(),
});

export type LyricsInput = z.infer<typeof lyricsInputSchema>;
export type MusicPromptInput = z.infer<typeof musicPromptInputSchema>;
