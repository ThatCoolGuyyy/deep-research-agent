#!/usr/bin/env node
import 'dotenv/config';
import { Command } from 'commander';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { stdin as input, stdout as output } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { runDeepResearch } from './framework/orchestrator.js';
import type { ClarificationFollowUp, DeepResearchArtifacts } from './types/workflow.js';
import { shutdownTavilyMcp } from './utils/mcp.js';

interface CliOptions {
  query?: string;
  deep?: boolean;
  json?: boolean;
  silent?: boolean;
}

interface RuntimeOptions {
  query: string;
  deep: boolean;
  json: boolean;
  silent: boolean;
  interactive: boolean;
}

function ensureApiKey() {
  if (!process.env.OPENAI_API_KEY) {
    console.warn(
      'Warning: OPENAI_API_KEY is not set. The Agents SDK requires an API key to function correctly.',
    );
  }
}

async function main() {
  const options = parseCliOptions();

  ensureApiKey();

  const logStatus = createStatusLogger(options);
  let artifacts: DeepResearchArtifacts | undefined;
  let savedReportPath: string | undefined;

  try {
    artifacts = await runDeepResearch({
      query: options.query,
      deep: options.deep,
      onStatus: logStatus,
      onClarification: async (clarification) => {
        if (shouldPrint(options)) {
          printClarification(clarification);
        }
        if (!options.interactive) {
          return;
        }
        return promptForClarificationInput(clarification);
      },
    });

    savedReportPath = await saveReport(
      artifacts.finalMarkdown,
      artifacts.finalQuery ?? artifacts.clarification.refined_query,
    );

    if (options.json) {
      printJsonResult(artifacts, options, savedReportPath);
      return;
    }

    printReportPathOnly(savedReportPath);
  } catch (error) {
    console.error('Deep research flow failed:', error);
    process.exitCode = 1;
  }
}

main()
  .finally(async () => {
    await shutdownTavilyMcp();
    process.exit(process.exitCode ?? 0);
  });

function parseCliOptions(): RuntimeOptions {
  const program = new Command();

  program
    .name('deepresearch')
    .description('CLI workflow that runs a Deep Research pipeline using the OpenAI Agents SDK.')
    .option('-q, --query <text>', 'Topic or question to research.')
    .option('--deep', 'Enable deeper sub-agent dives for additional insights.', false)
    .option('--json', 'Return the entire research artifact as JSON.', false)
    .option('--silent', 'Suppress intermediate logs and only print the final report.', false)
    .showHelpAfterError('(add --help for usage information)')
    .parse(process.argv);

  const options = program.opts<CliOptions>();

  if (!options.query) {
    program.error('Please provide a research query via --query "<topic>".');
  }

  return {
    query: options.query ?? '',
    deep: Boolean(options.deep),
    json: Boolean(options.json),
    silent: Boolean(options.silent),
    interactive: !options.silent && !options.json,
  };
}

function shouldPrint(options: RuntimeOptions): boolean {
  return !options.silent && !options.json;
}

function createStatusLogger(options: RuntimeOptions) {
  return (message: string) => {
    if (shouldPrint(options)) {
      console.log(message);
    }
  };
}

function printJsonResult(
  artifacts: DeepResearchArtifacts,
  options: RuntimeOptions,
  reportPath: string,
) {
  console.log(
    JSON.stringify(
      {
        ...artifacts,
        query: options.query,
        deep: options.deep,
        reportPath,
      },
      null,
      2,
    ),
  );
}

function printClarification(clarification: DeepResearchArtifacts['clarification']) {
  console.log('\n--- Clarification ---');
  console.log(`Refined query: ${clarification.refined_query}`);
  if (clarification.assumptions.length > 0) {
    console.log('Assumptions:');
    for (const assumption of clarification.assumptions) {
      console.log(`- ${assumption}`);
    }
  }
  if (clarification.clarifying_questions.length > 0) {
    console.log('Clarifying questions:');
    for (const question of clarification.clarifying_questions) {
      console.log(`- ${question}`);
    }
  }
}

function printReportPathOnly(reportPath: string) {
  const relativePath = path.relative(process.cwd(), reportPath);
  console.log(relativePath);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const reportsDir = path.join(projectRoot, 'src', 'reports');

function sanitizeForFilename(text: string): string {
  const normalized = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return normalized.length > 0 ? normalized : 'report';
}

async function saveReport(markdown: string, finalQuery: string): Promise<string> {
  await mkdir(reportsDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const slug = sanitizeForFilename(finalQuery);
  const fileName = `${slug}-${timestamp}.md`;
  const reportPath = path.join(reportsDir, fileName);
  await writeFile(reportPath, markdown, 'utf8');
  return reportPath;
}

async function promptForClarificationInput(
  clarification: DeepResearchArtifacts['clarification'],
): Promise<ClarificationFollowUp | undefined> {
  if (clarification.clarifying_questions.length === 0) {
    return undefined;
  }

  console.log('\nProvide any additional context to fine-tune the research.');
  const rl = createInterface({ input, output });

  const collectedAnswers: string[] = [];
  if (clarification.clarifying_questions.length > 0) {
    for (const question of clarification.clarifying_questions) {
      const response = (await rl.question(`\n${question}\n> `)).trim();
      if (response.length > 0) {
        collectedAnswers.push(`Question: ${question}\nAnswer: ${response}`);
      }
    }
  }

  rl.close();

  console.log(`\nProceeding with: ${clarification.refined_query}`);

  if (collectedAnswers.length === 0) {
    return undefined;
  }

  const additionalContext = collectedAnswers
    .map((answer, idx) => `Answer ${idx + 1}:\n${answer}`)
    .join('\n\n');

  return {
    finalQuery: clarification.refined_query,
    additionalContext,
  };
}
