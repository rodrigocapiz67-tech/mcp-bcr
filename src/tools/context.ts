import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { DatabaseManager } from '../db/manager.js';

export function registerContextTools(server: McpServer, db: DatabaseManager): void {
  server.tool(
    'context_get',
    'Get a context value by key',
    { key: z.string().describe('The context key to retrieve') },
    async ({ key }) => {
      const context = db.getContext(key);
      if (!context) {
        return { content: [{ type: 'text', text: `No context found for key: ${key}` }] };
      }
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(context, null, 2)
        }]
      };
    }
  );

  server.tool(
    'context_set',
    'Set a context value',
    {
      key: z.string().describe('The context key'),
      value: z.string().describe('The value to store'),
      metadata: z.record(z.any()).optional().describe('Optional metadata')
    },
    async ({ key, value, metadata }) => {
      const id = db.setContext(key, value, metadata || {});
      return {
        content: [{
          type: 'text',
          text: `Context set successfully. ID: ${id}`
        }]
      };
    }
  );

  server.tool(
    'context_delete',
    'Delete a context entry',
    { key: z.string().describe('The context key to delete') },
    async ({ key }) => {
      const deleted = db.deleteContext(key);
      return {
        content: [{
          type: 'text',
          text: deleted ? `Context deleted: ${key}` : `No context found for key: ${key}`
        }]
      };
    }
  );

  server.tool(
    'context_list',
    'List all context entries',
    { pattern: z.string().optional().describe('Optional pattern to filter keys') },
    async ({ pattern }) => {
      const contexts = db.listContext(pattern);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(contexts, null, 2)
        }]
      };
    }
  );
}
