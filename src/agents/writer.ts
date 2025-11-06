import { run } from '@openai/agents';
import { z } from 'zod';
import type { SectionResearchResult } from '../types/research.js';
import type { WriterArgs } from '../types/writer.js';
import { BaseAgent } from './base.js';
import { ensureFinalOutput } from '../utils/llm.js';

type WriterContext = unknown;

export const WriterOutputSchema = z.object({
  markdown: z
    .string()
    .min(200)
    .describe('Well-structured markdown document that synthesizes all research findings.'),
});

export type WriterOutput = z.infer<typeof WriterOutputSchema>;

class WriterAgent extends BaseAgent<WriterContext, typeof WriterOutputSchema> {
  constructor() {
    super({
      name: 'WriterAgent',
      instructions: [
        'You craft a cohesive markdown research report from structured findings.',
        'Use the provided outline to organize sections. Each section should synthesize findings into narrative form.',
        'Every factual or numerical sentence must cite its supporting source inline using the exact Markdown link format [Source Title](URL); never group citations at the end of a paragraph or section.',
        'Do not create reference lists or citation blocks—sources should appear immediately after the clause they support.',
        'Use bullet lists or tables when they improve clarity.',
        'Finish with a conclusion tying together the main insights and potential next steps.',
      ].join(' '),
      outputType: WriterOutputSchema,
      handoffDescription: 'Transforms research findings into a polished markdown report.',
    });
  }
}

const writerAgent = new WriterAgent();

/**
 * Convert structured research output into a set of narrative hints for the writer agent.
 * The hints remind the model which citations belong with which insights.
 */
function serializeSection(section: SectionResearchResult): string {
  const findings = section.findings
    .map((finding, idx) => {
      const citations = finding.citations
        .map(
          (citation) =>
            `- ${citation.title}: ${citation.snippet} (link: ${citation.url})`,
        )
        .join('\n');
      return [
        `Finding ${idx + 1}: ${finding.focus}`,
        `Insight: ${finding.insight}`,
        'Use these sources inline as you write:',
        citations,
      ].join('\n');
    })
    .join('\n\n');

  const deepDiveNotes =
    section.deep_dives.length > 0
      ? [
          'Deep dive expansions:',
          ...section.deep_dives.map(
            (dive, idx) =>
              [
                `${idx + 1}. ${dive.focus}`,
                `Insights: ${dive.deeper_insights.join(' ')}`,
                'Supporting sources:',
                ...dive.citations.map(
                  (citation) =>
                    `- ${citation.title}: ${citation.snippet} (link: ${citation.url})`,
                ),
              ].join('\n'),
          ),
        ].join('\n')
      : 'No deep dive additions.';

  const followUps =
    section.follow_up_prompts.length > 0
      ? `Unresolved prompts: ${section.follow_up_prompts.join('; ')}`
      : 'All key prompts addressed.';

  return [
    `Section: ${section.section}`,
    `Summary: ${section.summary}`,
    findings,
    deepDiveNotes,
    followUps,
  ].join('\n');
}

export async function writeReport({ refinedQuery, outline, research }: WriterArgs): Promise<WriterOutput> {
  const outlineDescription = outline
    .map(
      (section, idx) =>
        `${idx + 1}. ${section.title} -> Focus question: ${section.focus}. Key points: ${section.key_points.join('; ')}`,
    )
    .join('\n');

  const researchDigest = research.map(serializeSection).join('\n\n---\n\n');

  const prompt = [
    `Overall query: ${refinedQuery}`,
    'Outline specification:',
    outlineDescription,
    'Research findings by section:',
    researchDigest,
    'Write a markdown report that faithfully represents the evidence and maintains narrative flow.',
    'Requirements:',
    '- Integrate each cited fact with an inline Markdown link in the form [Title](URL) placed immediately after the supporting clause.',
    '- Do not create consolidated citation lists or move links to the end of sections.',
    '- If multiple sources support a single sentence, keep all relevant links inline within that sentence.',
  ].join('\n\n');

  const writerResult = await run(writerAgent, prompt);
  return ensureFinalOutput<WriterOutput>(writerResult, writerAgent.name);
}
