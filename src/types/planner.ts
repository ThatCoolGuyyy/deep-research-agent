import { z } from 'zod';

/**
 * Schema and types used by the planning agent to produce report outlines.
 */
export const OutlineSectionSchema = z.object({
  title: z.string().min(3).describe('Section heading for the final report.'),
  focus: z.string().min(5).describe('One guiding question or angle this section must answer.'),
  key_points: z
    .array(z.string())
    .min(2)
    .max(5)
    .describe('Bulleted points the researcher should cover.'),
});

export type OutlineSection = z.infer<typeof OutlineSectionSchema>;

export const PlannerStructuredOutputSchema = z.object({
  outline: z
    .array(OutlineSectionSchema)
    .min(3)
    .max(6)
    .describe('Report outline ordered from introduction/context to synthesis/conclusion.'),
});

export type PlannerStructuredOutput = z.infer<typeof PlannerStructuredOutputSchema>;
export type PlannerOutput = PlannerStructuredOutput['outline'];
