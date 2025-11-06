import {
  MCPServer,
  MCPServerSSE,
  MCPServerStreamableHttp,
  MCPServerStdio,
  Tool,
  mcpToFunctionTool,
} from '@openai/agents';

const DEFAULT_TOOL_NAME_CANDIDATES = ['tavily_search', 'search', 'web_search'];

let tavilyServerPromise: Promise<MCPServer> | null = null;
let tavilyToolPromise: Promise<Tool<any>> | null = null;
let cleanupRegistered = false;

async function resolveTavilyServer(): Promise<MCPServer> {
  if (!tavilyServerPromise) {
    tavilyServerPromise = createAndConnectServer().catch((error) => {
      tavilyServerPromise = null;
      throw error;
    });
  }
  return tavilyServerPromise;
}

async function createAndConnectServer(): Promise<MCPServer> {
  const server = createServerFromEnv();
  await server.connect();
  registerCleanup(server);
  return server;
}

function createServerFromEnv(): MCPServer {
  const sseUrl = process.env.TAVILY_MCP_SSE_URL?.trim();
  const httpUrl = process.env.TAVILY_MCP_HTTP_URL?.trim();
  const genericUrl = process.env.TAVILY_MCP_URL?.trim();
  const fullCommand = process.env.TAVILY_MCP_FULL_COMMAND?.trim();
  const command = process.env.TAVILY_MCP_COMMAND?.trim();
  const timeout = parseOptionalInteger(process.env.TAVILY_MCP_TIMEOUT_MS);
  const name = process.env.TAVILY_MCP_SERVER_NAME?.trim() || 'tavily-mcp';

  if (sseUrl) {
    return new MCPServerSSE({
      url: sseUrl,
      cacheToolsList: true,
      timeout,
      name,
    });
  }

  if (httpUrl) {
    return new MCPServerStreamableHttp({
      url: httpUrl,
      cacheToolsList: true,
      timeout,
      name,
    });
  }

  if (genericUrl) {
    return new MCPServerSSE({
      url: genericUrl,
      cacheToolsList: true,
      timeout,
      name,
    });
  }

  const stdioOptions = buildStdioOptions({ fullCommand, command, timeout, name });
  if (stdioOptions) {
    return new MCPServerStdio(stdioOptions);
  }

  throw new Error(
    'No Tavily MCP connection details provided. Set TAVILY_MCP_SSE_URL, TAVILY_MCP_HTTP_URL, ' +
      'TAVILY_MCP_URL, or TAVILY_MCP_COMMAND/TAVILY_MCP_FULL_COMMAND in your environment.',
  );
}

function buildStdioOptions({
  fullCommand,
  command,
  timeout,
  name,
}: {
  fullCommand?: string;
  command?: string;
  timeout?: number;
  name: string;
}) {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value !== 'string' || value.length === 0) {
      continue;
    }
    if (key === 'TAVILY_MCP_FULL_COMMAND' || key === 'TAVILY_MCP_COMMAND' || key === 'TAVILY_MCP_ARGS') {
      continue;
    }
    if (key.startsWith('TAVILY_')) {
      env[key] = value;
    }
  }

  if (fullCommand) {
    return {
      fullCommand,
      cacheToolsList: true,
      timeout,
      name,
      env,
    };
  }

  if (command) {
    const args = tokenizeArgs(process.env.TAVILY_MCP_ARGS);
    return {
      command,
      args,
      cacheToolsList: true,
      timeout,
      name,
      env,
    };
  }

  return undefined;
}

function tokenizeArgs(argString?: string): string[] | undefined {
  if (!argString) {
    return undefined;
  }
  const tokens = argString
    .split(' ')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
  return tokens.length > 0 ? tokens : undefined;
}

function parseOptionalInteger(value?: string): number | undefined {
  if (!value) {
    return undefined;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function registerCleanup(server: MCPServer) {
  if (cleanupRegistered) {
    return;
  }
  cleanupRegistered = true;

  const cleanup = async () => {
    try {
      await server.close();
    } catch {
      // ignore cleanup errors
    }
  };

  process.once('exit', () => {
    void cleanup();
  });

  process.once('SIGINT', () => {
    void cleanup().finally(() => {
      process.exit(0);
    });
  });

  process.once('SIGTERM', () => {
    void cleanup().finally(() => {
      process.exit(0);
    });
  });
}

/** Fetch (and cache) the Tavily search tool exposed via MCP. */
export async function getTavilySearchTool(): Promise<Tool<any>> {
  if (!tavilyToolPromise) {
    tavilyToolPromise = loadSearchTool().catch((error) => {
      tavilyToolPromise = null;
      throw error;
    });
  }
  return tavilyToolPromise;
}

async function loadSearchTool(): Promise<Tool<any>> {
  const server = await resolveTavilyServer();
  const rawTools = await server.listTools();
  const tools = rawTools.map((tool) => mcpToFunctionTool(tool as any, server, false));
  if (tools.length === 0) {
    throw new Error(
      'The Tavily MCP server did not return any tools. Verify the server is running and exposes a search tool.',
    );
  }

  const preferredName = process.env.TAVILY_MCP_TOOL_NAME?.trim();
  const preferredNames = [
    preferredName,
    ...DEFAULT_TOOL_NAME_CANDIDATES.filter(
      (candidate) => !preferredName || candidate !== preferredName,
    ),
  ].filter((name): name is string => typeof name === 'string' && name.length > 0);

  for (const target of preferredNames) {
    const match = tools.find((tool) => tool.name === target);
    if (match) {
      return match;
    }
  }

  return tools[0];
}

/**
 * Reset cached tool/server references and close the underlying MCP connection.
 * Call once when the CLI is exiting to avoid hanging processes.
 */
export async function shutdownTavilyMcp(): Promise<void> {
  const serverPromise = tavilyServerPromise;
  tavilyServerPromise = null;
  tavilyToolPromise = null;
  cleanupRegistered = false;

  if (!serverPromise) {
    return;
  }

  try {
    const server = await serverPromise;
    await server.close();
  } catch {
    // Ignore shutdown errors to avoid masking original results.
  }
}
