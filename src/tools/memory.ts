import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { MemoryStore } from '../memory/store.js';

export function registerMemoryTools(server: McpServer, memory: MemoryStore): void {
  server.tool(
    'memory_store',
    'Store a memory entry',
    {
      content: z.string().describe('The memory content to store'),
      type: z.enum(['episodic', 'semantic', 'procedural']).optional().describe('Memory type'),
      tags: z.array(z.string()).optional().describe('Tags for categorization')
    },
    async ({ content, type, tags }) => {
      const id = await memory.store(content, type, tags || []);
      return {
        content: [{
          type: 'text',
          text: `Memory stored successfully. ID: ${id}`
        }]
      };
    }
  );

  server.tool(
    'memory_recall',
    'Search and recall memories',
    {
      query: z.string().describe('Search query'),
      limit: z.number().optional().describe('Maximum number of results')
    },
    async ({ query, limit }) => {
      const memories = await memory.recall(query, limit || 10);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(memories, null, 2)
        }]
      };
    }
  );

  server.tool(
    'memory_get',
    'Get a specific memory by ID',
    { id: z.string().describe('Memory ID') },
    async ({ id }) => {
      const memoryEntry = memory.get(id);
      if (!memoryEntry) {
        return { content: [{ type: 'text', text: `No memory found with ID: ${id}` }] };
      }
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(memoryEntry, null, 2)
        }]
      };
    }
  );

  server.tool(
    'memory_delete',
    'Delete a memory entry',
    { id: z.string().describe('Memory ID to delete') },
    async ({ id }) => {
      const deleted = memory.remove(id);
      return {
        content: [{
          type: 'text',
          text: deleted ? `Memory deleted: ${id}` : `No memory found with ID: ${id}`
        }]
      };
    }
  );

  server.tool(
    'memory_find_by_tag',
    'Find memories by tag',
    { tag: z.string().describe('Tag to search for') },
    async ({ tag }) => {
      const memories = memory.findByTag(tag);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(memories, null, 2)
        }]
      };
    }
  );

  server.tool(
    'memory_find_similar',
    'Find similar memories based on content',
    {
      content: z.string().describe('Content to find similar memories for'),
      limit: z.number().optional().describe('Maximum number of results')
    },
    async ({ content, limit }) => {
      const memories = await memory.findSimilar(content, limit || 5);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(memories, null, 2)
        }]
      };
    }
  );
}
