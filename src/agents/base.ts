import { Agent, type AgentOptions, type AgentOutputType } from '@openai/agents';

export const DEFAULT_MODEL = process.env.OPENAI_DEFAULT_MODEL ?? 'gpt-4.1-mini';

/**
 * Base agent that applies shared defaults (e.g., fallback model) for all domain-specific agents.
 */
export class BaseAgent<TContext, TOutput extends AgentOutputType> extends Agent<TContext, TOutput> {
  constructor(options: AgentOptions<TContext, TOutput>) {
    super({
      ...options,
      model: options.model ?? DEFAULT_MODEL,
    });
  }
}
