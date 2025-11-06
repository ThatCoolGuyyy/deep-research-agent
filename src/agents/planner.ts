import { run } from '@openai/agents';
import { BaseAgent } from './base.js';
import { ensureFinalOutput } from '../utils/llm.js';
import {
  PlannerStructuredOutputSchema,
  type PlannerStructuredOutput,
  type PlannerOutput,
} from '../types/planner.js';

class PlannerAgent extends BaseAgent<unknown, typeof PlannerStructuredOutputSchema> {
  constructor() {
    super({
      name: 'PlannerAgent',
      instructions: [
        'You design structured outlines for deep research reports.',
        'Ensure section titles reflect narrative flow and the focus question is phrased as a single sentence question.',
        'Key points should be action-oriented prompts for the researcher.',
        'Always start with context-setting and end with synthesis or recommendations.',
      ].join(' '),
      outputType: PlannerStructuredOutputSchema,
      handoffDescription: 'Creates a multi-section outline that guides subsequent research.',
    });
  }
}

const plannerAgent = new PlannerAgent();

export async function planOutline(refinedQuery: string): Promise<PlannerOutput> {
  const result = await run(plannerAgent, refinedQuery);
  const structured = ensureFinalOutput<PlannerStructuredOutput>(result, plannerAgent.name);
  return structured.outline;
}
