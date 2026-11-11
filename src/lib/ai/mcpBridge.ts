/**
 * Renderer half of the MCP bridge. The Electron main process owns the local
 * HTTP server, because only it can listen on a socket; the data still lives in
 * IndexedDB here, so every MCP tool call is handed to this module and executed
 * through the very same tool catalogue the chat assistant uses.
 */
import { desktop } from '@/lib/desktop';
import { AI_TOOLS, runTool } from './tools';

export function startMcpBridge(): () => void {
  const mcp = desktop?.mcp;
  if (!mcp) return () => {};

  mcp.setTools(
    AI_TOOLS.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }))
  );

  return mcp.onToolCall(async ({ id, name, args }) => {
    const outcome = await runTool(name, args);
    mcp.result(id, outcome);
  });
}
