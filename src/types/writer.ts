import type { OutlineSection } from './planner.js';
import type { SectionResearchResult } from './research.js';

export interface WriterArgs {
  refinedQuery: string;
  outline: OutlineSection[];
  research: SectionResearchResult[];
}
