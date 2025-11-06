import { z } from 'zod';
import type { OutlineSection } from './planner.js';

export const CitationSchema = z.object({
  title: z.string().min(3),
  url: z
    .string()
    .regex(/^https?:\/\/\S+$/i, 'Must be an absolute HTTP(s) URL.')
    .describe('Canonical URL for the cited source.'),
  snippet: z.string().min(10),
});

export const ResearchFindingSchema = z.object({
  focus: z.string().min(3),
  insight: z.string().min(10),
  citations: z.array(CitationSchema).min(1),
});

export const ResearchSectionResultSchema = z.object({
  section: z.string(),
  summary: z.string().min(20),
  findings: z.array(ResearchFindingSchema).min(1),
  follow_up_prompts: z
    .array(z.string())
    .describe('Optional deeper investigation prompts to explore in deep mode.')
    .default([]),
});

export type ResearchSectionResult = z.infer<typeof ResearchSectionResultSchema>;

export const DeepDiveFindingSchema = z.object({
  focus: z.string().min(3),
  deeper_insights: z.array(z.string()).min(1),
  citations: z.array(CitationSchema).min(1),
  implications: z
    .array(z.string())
    .describe('Practical implications or recommendations derived from the deeper research.')
    .default([]),
});

export type DeepDiveFinding = z.infer<typeof DeepDiveFindingSchema>;

export interface ResearchContext {
  refinedQuery: string;
  section: OutlineSection;
  additionalContext?: string;
}

export interface DeepDiveContext extends ResearchContext {
  prompt: string;
}

export interface SectionResearchArgs {
  refinedQuery: string;
  section: OutlineSection;
  deepMode?: boolean;
  additionalContext?: string;
}

export interface SectionResearchResult extends ResearchSectionResult {
  deep_dives: DeepDiveFinding[];
}
