import { run, type Agent, type Tool } from '@openai/agents';
import { BaseAgent } from './base.js';
import { ensureFinalOutput } from '../utils/llm.js';
import { getTavilySearchTool } from '../utils/mcp.js';
import {
  CitationSchema,
  DeepDiveFindingSchema,
  ResearchSectionResultSchema,
  type ResearchSectionResult,
  type ResearchContext,
  type SectionResearchArgs,
  type SectionResearchResult,
  type DeepDiveContext,
  type DeepDiveFinding,
} from '../types/research.js';

/** Agent responsible for compiling evidence-backed findings for a single outline section. */
class ResearcherAgent extends BaseAgent<ResearchContext, typeof ResearchSectionResultSchema> {
  constructor(searchTool: Tool<any>) {
    const searchToolName = searchTool.name;
    super({
      name: 'ResearcherAgent',
      instructions: [
        'You collect evidence-backed findings for a single section of a research report.',
        'Prioritize factual accuracy and note when evidence maps directly to a key point.',
        `Call the ${searchToolName} MCP search tool whenever you need supporting citations from Tavily.`,
        'Summaries should synthesize the key takeaways, not restate the prompt.',
        'Include 1-3 follow_up_prompts when additional depth would strengthen the section.',
      ].join(' '),
      tools: [searchTool],
      outputType: ResearchSectionResultSchema,
      handoffDescription:
        'Compiles findings, insights, and citations for a specific section of the research outline.',
    });
  }
}

/** Agent that performs optional follow-up dives for prompts raised by the primary researcher. */
class DeepDiveAgent extends BaseAgent<DeepDiveContext, typeof DeepDiveFindingSchema> {
  constructor(searchTool: Tool<any>) {
    const searchToolName = searchTool.name;
    super({
      name: 'DeepDiveAgent',
      instructions: [
        'You expand on a focused research prompt by gathering richer context, counterpoints, and implications.',
        `Use the ${searchToolName} MCP search tool to ground each insight with at least one citation.`,
        'Distill key deeper_insights as crisp bullet statements. Where relevant, identify implications or recommendations.',
      ].join(' '),
      tools: [searchTool],
      outputType: DeepDiveFindingSchema,
      handoffDescription:
        'Performs intensive follow-up research on a narrow question prompted by the research lead.',
    });
  }
}

let researcherAgentPromise:
  | Promise<Agent<ResearchContext, typeof ResearchSectionResultSchema>>
  | null = null;
let deepDiveAgentPromise:
  | Promise<Agent<DeepDiveContext, typeof DeepDiveFindingSchema>>
  | null = null;

async function getResearcherAgent(): Promise<Agent<ResearchContext, typeof ResearchSectionResultSchema>> {
  if (!researcherAgentPromise) {
    researcherAgentPromise = createResearcherAgent().catch((error) => {
      researcherAgentPromise = null;
      throw error;
    });
  }
  return researcherAgentPromise;
}

async function getDeepDiveAgent(): Promise<Agent<DeepDiveContext, typeof DeepDiveFindingSchema>> {
  if (!deepDiveAgentPromise) {
    deepDiveAgentPromise = createDeepDiveAgent().catch((error) => {
      deepDiveAgentPromise = null;
      throw error;
    });
  }
  return deepDiveAgentPromise;
}

async function createResearcherAgent(): Promise<
  Agent<ResearchContext, typeof ResearchSectionResultSchema>
> {
  const searchTool = await getTavilySearchTool();
  return new ResearcherAgent(searchTool);
}

async function createDeepDiveAgent(): Promise<Agent<DeepDiveContext, typeof DeepDiveFindingSchema>> {
  const searchTool = await getTavilySearchTool();
  return new DeepDiveAgent(searchTool);
}

/**
 * Run the researcher workflow for a single section, optionally triggering deep dives.
 */
export async function researchSection({
  refinedQuery,
  section,
  deepMode = false,
  additionalContext,
}: SectionResearchArgs): Promise<SectionResearchResult> {
  const researcherAgent = await getResearcherAgent();
  const basePrompt = [
    `Research focus: ${refinedQuery}`,
    `Section title: ${section.title}`,
    `Section question: ${section.focus}`,
    `Key points to cover:`,
    ...section.key_points.map((point, idx) => `${idx + 1}. ${point}`),
    'Produce findings that map directly to these points and cite sources.',
  ];
  if (additionalContext) {
    basePrompt.push('Additional context to incorporate:');
    basePrompt.push(additionalContext);
  }

  const researchResult = await run(researcherAgent, basePrompt.join('\n'), {
    context: { refinedQuery, section, additionalContext },
  });

  const sectionResult = ensureFinalOutput<ResearchSectionResult>(
    researchResult,
    researcherAgent.name,
  );
  const deepDiveResults: DeepDiveFinding[] = [];

  if (deepMode && sectionResult.follow_up_prompts.length > 0) {
    const deepDiveAgent = await getDeepDiveAgent();
    for (const prompt of sectionResult.follow_up_prompts) {
      const deepPrompt = [
        `Primary query: ${refinedQuery}`,
        `Section: ${section.title}`,
        `Deep dive prompt: ${prompt}`,
        'Provide richer insights and actionable implications grounded in citations.',
      ].join('\n');
      const deepPromptParts = [deepPrompt];
      if (additionalContext) {
        deepPromptParts.push('Additional context to respect:', additionalContext);
      }

      const deepDive = await run(deepDiveAgent, deepPromptParts.join('\n'), {
        context: { refinedQuery, section, prompt, additionalContext },
      });

      const deepOutput = ensureFinalOutput<DeepDiveFinding>(deepDive, deepDiveAgent.name);
      deepDiveResults.push(deepOutput);
    }
  }

  const mergedFindings = [...sectionResult.findings];

  for (const deepFinding of deepDiveResults) {
    mergedFindings.push({
      focus: deepFinding.focus,
      insight: deepFinding.deeper_insights.join(' '),
      citations: deepFinding.citations,
    });
  }

  return {
    ...sectionResult,
    findings: mergedFindings,
    deep_dives: deepDiveResults,
  };
}
