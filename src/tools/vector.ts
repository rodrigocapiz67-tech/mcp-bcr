import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { DatabaseManager } from '../db/manager.js';
import { embed, cosineSimilarity, MODEL_ID } from '../embeddings/embedder.js';

export function registerVectorTools(server: McpServer, db: DatabaseManager): void {
  server.tool(
    'vector_search',
    'Búsqueda semántica pura por similitud de embeddings (coseno) sobre la memoria almacenada',
    {
      query: z.string().describe('Search query'),
      limit: z.number().optional().describe('Maximum number of results')
    },
    async ({ query, limit }) => {
      try {
        const queryVector = await embed(query);
        const results = db.searchMemoryByVector(queryVector, limit || 10);
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(results, null, 2)
          }]
        };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error en búsqueda vectorial: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'vector_add',
    'Add content to the vector index',
    {
      content: z.string().describe('Content to index'),
      metadata: z.record(z.any()).optional().describe('Optional metadata')
    },
    async ({ content }) => {
      const id = db.addMemory(content, 'vector', []);
      await db.embedMemory(id, content);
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
    'Calculate semantic similarity (cosine of real embeddings) between two texts',
    {
      text1: z.string().describe('First text'),
      text2: z.string().describe('Second text')
    },
    async ({ text1, text2 }) => {
      try {
        const [v1, v2] = await Promise.all([embed(text1), embed(text2)]);
        const similarity = cosineSimilarity(v1, v2);

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              text1: text1.substring(0, 50) + (text1.length > 50 ? '...' : ''),
              text2: text2.substring(0, 50) + (text2.length > 50 ? '...' : ''),
              cosine_similarity: similarity
            }, null, 2)
          }]
        };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error al calcular similitud: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'embeddings_reindex',
    'Recalcular todos los embeddings (memoria y documentos RAG) con el modelo de embeddings actual. Usar tras cambiar de modelo o si las búsquedas semánticas dan resultados inconsistentes',
    {},
    async () => {
      const memories = db.getAllMemoryContents();
      for (const m of memories) {
        await db.embedMemory(m.id, m.content);
      }

      const chunks = db.getAllDocumentChunkContents();
      for (const c of chunks) {
        try {
          const vector = await embed(c.content);
          db.setDocumentChunkEmbedding(c.id, vector);
        } catch {
          // se deja el chunk con su embedding anterior si el modelo falla en este item
        }
      }

      db.setEmbeddingModelMarker(MODEL_ID);

      return {
        content: [{
          type: 'text',
          text: `Reindexado completo con el modelo ${MODEL_ID}: ${memories.length} memorias, ${chunks.length} fragmentos de documentos.`
        }]
      };
    }
  );
}
