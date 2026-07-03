import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { DatabaseManager } from '../db/manager.js';

export function registerVectorTools(server: McpServer, db: DatabaseManager): void {
  server.tool(
    'vector_search',
    'Search for similar content using vector similarity',
    {
      query: z.string().describe('Search query'),
      limit: z.number().optional().describe('Maximum number of results')
    },
    async ({ query, limit }) => {
      const results = db.searchMemory(query, limit || 10);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(results, null, 2)
        }]
      };
    }
  );

  server.tool(
    'vector_add',
    'Add content to the vector index',
    {
      content: z.string().describe('Content to index'),
      metadata: z.record(z.any()).optional().describe('Optional metadata')
    },
    async ({ content, metadata }) => {
      const id = db.addMemory(content, 'vector', []);
      return {
        content: [{
          type: 'text',
          text: `Content added to vector index. ID: ${id}`
        }]
      };
    }
  );

  server.tool(
    'vector_similarity',
    'Calculate similarity between two texts',
    {
      text1: z.string().describe('First text'),
      text2: z.string().describe('Second text')
    },
    async ({ text1, text2 }) => {
      const words1 = text1.toLowerCase().split(/\s+/);
      const words2 = text2.toLowerCase().split(/\s+/);
      
      const set1 = new Set(words1);
      const set2 = new Set(words2);
      
      let intersection = 0;
      for (const word of set1) {
        if (set2.has(word)) intersection++;
      }
      
      const union = set1.size + set2.size - intersection;
      const similarity = union > 0 ? intersection / union : 0;
      
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            text1: text1.substring(0, 50) + (text1.length > 50 ? '...' : ''),
            text2: text2.substring(0, 50) + (text2.length > 50 ? '...' : ''),
            similarity: similarity,
            jaccard_index: similarity
          }, null, 2)
        }]
      };
    }
  );
}
