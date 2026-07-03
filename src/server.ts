import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { DatabaseManager } from './db/manager.js';
import { MemoryStore } from './memory/store.js';
import { KnowledgeGraph } from './graph/graph.js';
import { registerContextTools } from './tools/context.js';
import { registerMemoryTools } from './tools/memory.js';
import { registerGraphTools } from './tools/graph.js';
import { registerVectorTools } from './tools/vector.js';
import { registerBCRPTools } from './tools/bcrp.js';

export function createServer(): McpServer {
  const server = new McpServer({
    name: 'mcp-bcr',
    version: '1.0.0',
  });

  const db = new DatabaseManager();
  const memory = new MemoryStore(db);
  const graph = new KnowledgeGraph(db);

  registerContextTools(server, db);
  registerMemoryTools(server, memory);
  registerGraphTools(server, graph);
  registerVectorTools(server, db);
  registerBCRPTools(server, db);

  return server;
}

export async function startServer(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
