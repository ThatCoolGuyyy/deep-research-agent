import { run } from '@openai/agents';
import { z } from 'zod';
import { BaseAgent } from './base.js';
import { ensureFinalOutput } from '../utils/llm.js';
import type { ProofreaderArgs } from '../types/proofreader.js';

export const ProofreaderOutputSchema = z.object({
  markdown: z
    .string()
    .min(200)
    .describe('Cleaned markdown with consistent tone, formatting, and citation style.'),
});

export type ProofreaderOutput = z.infer<typeof ProofreaderOutputSchema>;

class ProofreaderAgent extends BaseAgent<unknown, typeof ProofreaderOutputSchema> {
  constructor() {
    super({
      name: 'ProofreaderAgent',
      instructions: [
        'You polish markdown research reports for clarity, coherence, and professionalism.',
        'Preserve every factual statement and citation. Do not introduce new claims.',
        'Keep citations inline exactly where they appear; never move them to the end of a section or combine them into lists.',
        'Ensure headings follow a logical hierarchy and paragraphs flow smoothly.',
        'Remove obvious redundancies and fix minor grammatical issues.',
      ].join(' '),
      outputType: ProofreaderOutputSchema,
      handoffDescription: 'Final editorial pass that ensures the report is publication ready.',
    });
  }
}

const proofreaderAgent = new ProofreaderAgent();

export async function proofreadMarkdown({ draftMarkdown }: ProofreaderArgs): Promise<ProofreaderOutput> {
  const prompt = [
    'Perform a meticulous proofread of the following markdown report.',
    'Focus on grammar, clarity, cohesion, and consistent inline citation formatting.',
    'Do not relocate citations; they must remain immediately after the statements they support.',
    'Return the improved markdown. Do not add new content.',
    '---',
    draftMarkdown,
  ].join('\n\n');

  const proofreaderResult = await run(proofreaderAgent, prompt);
  return ensureFinalOutput<ProofreaderOutput>(proofreaderResult, proofreaderAgent.name);
}
