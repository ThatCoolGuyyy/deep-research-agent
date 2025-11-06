import { run } from '@openai/agents';
import { z } from 'zod';
import { BaseAgent } from './base.js';
import { ensureFinalOutput } from '../utils/llm.js';

export const ClarifierOutputSchema = z.object({
  refined_query: z.string().describe('A clear, focused version of the original research query.'),
  assumptions: z
    .array(z.string())
    .describe('Notable assumptions that the researcher should validate or keep in mind.'),
  clarifying_questions: z
    .array(z.string())
    .describe('Questions that would further refine the scope if answered.'),
});

export type ClarifierOutput = z.infer<typeof ClarifierOutputSchema>;

class ClarifierAgent extends BaseAgent<unknown, typeof ClarifierOutputSchema> {
  constructor() {
    super({
      name: 'ClarifierAgent',
      instructions: [
        'You analyze research requests to remove ambiguity.',
        'Return a JSON object with keys refined_query, assumptions, and clarifying_questions following the schema.',
        'Be concise but note any critical context gaps or risky assumptions.',
        'If the request is already clear, keep clarifying_questions empty.',
      ].join(' '),
      outputType: ClarifierOutputSchema,
      handoffDescription:
        'Clarifies ambiguous research prompts by identifying assumptions and key follow-ups.',
    });
  }
}

const clarifierAgent = new ClarifierAgent();

export async function clarifyQuery(query: string): Promise<ClarifierOutput> {
  const result = await run(clarifierAgent, query);
  return ensureFinalOutput<ClarifierOutput>(result, clarifierAgent.name);
}
