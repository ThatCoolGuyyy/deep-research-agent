import { clarifyQuery } from '../agents/clarifier.js';
import { planOutline } from '../agents/planner.js';
import { researchSection } from '../agents/researcher.js';
import { writeReport } from '../agents/writer.js';
import { proofreadMarkdown } from '../agents/proofreader.js';
import type { PlannerOutput } from '../types/planner.js';
import type { SectionResearchResult, SectionResearchArgs } from '../types/research.js';
import type {
  ClarificationFollowUp,
  DeepResearchOptions,
  DeepResearchArtifacts,
} from '../types/workflow.js';

/**
 * End-to-end workflow that turns an open-ended query into a polished research report.
 * Steps: clarify intent → plan outline → research each section (with optional deep dives)
 * → write draft → proofread.
 */
export async function runDeepResearch({
  query,
  deep = false,
  onStatus,
  onClarification,
}: DeepResearchOptions): Promise<DeepResearchArtifacts> {
  if (!query || query.trim().length === 0) {
    throw new Error('Query is required to run deep research.');
  }

  const reportStatus = (message: string) => {
    onStatus?.(message);
  };

  reportStatus('Clarifying research query...');
  const clarification = await clarifyQuery(query);
  if (onClarification) {
    reportStatus('Awaiting clarification input...');
  }
  const followUp = (await onClarification?.(clarification)) ?? {};
  const finalQuery =
    typeof followUp.finalQuery === 'string' && followUp.finalQuery.trim().length > 0
      ? followUp.finalQuery.trim()
      : clarification.refined_query;
  const additionalContext =
    typeof followUp.additionalContext === 'string' && followUp.additionalContext.trim().length > 0
      ? followUp.additionalContext.trim()
      : undefined;

  reportStatus('Clarification complete.');

  const planningQuery = additionalContext
    ? `${finalQuery}\n\nAdditional context:\n${additionalContext}`
    : finalQuery;

  reportStatus('Planning research outline...');
  const outline = await planOutline(planningQuery);
  reportStatus(`Outline ready with ${outline.length} section${outline.length === 1 ? '' : 's'}.`);

  const research: SectionResearchResult[] = [];

  for (const section of outline) {
    const args: SectionResearchArgs = {
      refinedQuery: finalQuery,
      section,
      deepMode: deep,
      additionalContext,
    };

    reportStatus(`Researching section: ${section.title}`);
    const sectionResult = await researchSection(args);
    research.push(sectionResult);
    reportStatus(`Completed section: ${section.title}`);
  }

  reportStatus('Drafting report...');
  const writerResult = await writeReport({
    refinedQuery: planningQuery,
    outline,
    research,
  });

  reportStatus('Polishing final report...');
  const proofreaderResult = await proofreadMarkdown({
    draftMarkdown: writerResult.markdown,
  });

  reportStatus('Deep research flow complete.');

  return {
    clarification: { ...clarification, refined_query: finalQuery },
    outline,
    research,
    draftMarkdown: writerResult.markdown,
    finalMarkdown: proofreaderResult.markdown,
    finalQuery,
    additionalContext,
  };
}
