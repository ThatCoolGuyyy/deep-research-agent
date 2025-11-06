# Deep Research Agent (Open Source Clone)

Command-line workflow that reproduces OpenAI's Deep Research pipeline using the `@openai/agents` SDK, Tavily's MCP search tooling, and a layered orchestration of specialized agents. Provide a question, the system clarifies scope, plans an outline, gathers evidence-backed findings with live web citations, writes a cohesive report, and proofreads it before saving to disk.

## Features

- 🔄 End-to-end automated research loop (clarify → plan → research → write → proofread)
- 🧠 Modular agent architecture with a shared `BaseAgent` class for consistent defaults
- 🔎 Real citations via Tavily MCP search (remote or local server) instead of mock data
- 🧱 Strongly typed interfaces extracted under `src/types` for clear contracts between modules
- 🧰 CLI driven UX with optional deep dives, JSON output, or silent mode
- 🧹 Clean project layout with high-level docstrings and utilities that are easy to follow

## Requirements

- Node.js 22+
- npm (or pnpm/yarn if you prefer, though package-lock.json tracks npm)
- Access to the OpenAI Responses API
- Tavily API key (for MCP search)

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` (if present) or edit `.env` to include your credentials:
   ```dotenv
   OPENAI_API_KEY=sk-...
   TAVILY_API_KEY=tvly-...
   ```
3. Build the TypeScript sources:
   ```bash
   npm run build
   ```

## Configuring Tavily MCP Search

The research agents rely on a Model Context Protocol (MCP) server to perform factual search via Tavily. You can connect to a hosted endpoint or run one locally.

### Remote server (recommended)

```dotenv
TAVILY_API_KEY=tvly-...
TAVILY_MCP_HTTP_URL=https://mcp.tavily.com/mcp/?tavilyApiKey=tvly-...
# Optional: TAVILY_MCP_TIMEOUT_MS=60000
```

If the host provides an SSE endpoint replace `TAVILY_MCP_HTTP_URL` with `TAVILY_MCP_SSE_URL=https://...`.

### Local CLI server

```dotenv
TAVILY_API_KEY=tvly-...
TAVILY_MCP_COMMAND=npx
TAVILY_MCP_ARGS=@modelcontextprotocol/cli@latest serve tavily --stdio
```

Run the server in a separate terminal and keep it alive while executing the research workflow.

### Custom options

- `TAVILY_MCP_TIMEROUT_MS`: fail fast when the server is slow/unresponsive.
- `TAVILY_MCP_TOOL_NAME`: force a specific tool name if the server exposes more than one.
- `TAVILY_MCP_SERVER_NAME`: name the connection for logging.

## Usage

```bash
npm start -- --query "What are the economic impacts of a lunar mining industry?"
```

Useful flags:

- `--deep`: triggers deep dive agents for follow-up prompts per section.
- `--json`: emit the full artifacts object (clarification, outline, research findings, final markdown, etc.).
- `--silent`: log nothing except the saved report path.

The default run prints the relative filename of the generated report under `src/reports/`.

### Example output

```
Clarifying research query...
Planning research outline...
Researching section: Economic feasibility of lunar mining
...
src/reports/economic-impacts-of-a-lunar-mining-industry-2025-11-05T21-45-32-872Z.md
```

## Project Structure

```
src/
  agents/         # Agent classes that extend BaseAgent (clarifier, planner, researcher, writer, proofreader)
  framework/      # Orchestration logic (runDeepResearch)
  main.ts         # CLI entry point
  reports/        # Generated markdown reports
  types/          # Shared schemas/interfaces (planner, research, workflow, writer, proofreader)
  utils/          # MCP helpers, validation utilities
```

### Agents

- `BaseAgent` (`src/agents/base.ts`): wraps `@openai/agents` Agent providing a default model and consistent configuration surface.
- Each concrete agent (`clarifier`, `planner`, `researcher`, `writer`, `proofreader`) subclasses `BaseAgent`, making behavior obvious and discoverable.
- Research agent spins up Tavily-powered researcher and deep-dive agents lazily to avoid repeated MCP negotiation.

### Workflow Types

Shared interfaces (`ClarificationFollowUp`, `DeepResearchOptions`, `DeepResearchArtifacts`, `SectionResearchArgs`, etc.) live under `src/types`. This keeps orchestration logic easy to read and avoids circular dependencies.

## Development Notes

- Build: `npm run build`
- During development you can run `npm start -- --query ...` with the `DEBUG=openai-agents:*` env var to see detailed MCP and agent logs.
- Reports auto-save under `src/reports/` with a slugified filename and ISO timestamp.
- The CLI shuts down cleanly by closing the MCP connection via `shutdownTavilyMcp` on exit.

## License

MIT — see `LICENSE` if provided. Use at your own discretion; remember to comply with OpenAI and Tavily terms of service when supplying API keys.
