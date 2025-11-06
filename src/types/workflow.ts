import type { ClarifierOutput } from '../agents/clarifier.js';
import type { PlannerOutput } from './planner.js';
import type { SectionResearchResult } from './research.js';

export interface ClarificationFollowUp {
  finalQuery?: string;
  additionalContext?: string;
}

export interface DeepResearchOptions {
  query: string;
  deep?: boolean;
  onStatus?: (message: string) => void;
  onClarification?: (
    clarification: ClarifierOutput,
  ) => void | ClarificationFollowUp | Promise<void | ClarificationFollowUp>;
}

export interface DeepResearchArtifacts {
  clarification: ClarifierOutput;
  outline: PlannerOutput;
  research: SectionResearchResult[];
  draftMarkdown: string;
  finalMarkdown: string;
  finalQuery: string;
  additionalContext?: string;
}
