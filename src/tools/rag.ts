import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { DatabaseManager } from '../db/manager.js';
import { embed } from '../embeddings/embedder.js';
import { chunkText, fetchDocumentText } from '../rag/ingest.js';

export function registerRagTools(server: McpServer, db: DatabaseManager): void {
  server.tool(
    'docs_ingest',
    'Ingerir un documento (URL de PDF/HTML/texto, o texto plano) para búsqueda semántica posterior con docs_search',
    {
      source: z.string().describe('URL del documento a descargar, o el texto plano si isText=true'),
      title: z.string().optional().describe('Título del documento (por defecto se infiere)'),
      isText: z.boolean().optional().describe('Si es true, "source" se trata como texto plano en vez de URL')
    },
    async ({ source, title, isText }) => {
      try {
        let text: string;
        let suggestedTitle: string;
        let sourceLabel: string;

        if (isText) {
          text = source;
          suggestedTitle = title || 'Documento sin título';
          sourceLabel = title || `texto-${Date.now()}`;
        } else {
          const fetched = await fetchDocumentText(source);
          text = fetched.text;
          suggestedTitle = title || fetched.suggestedTitle;
          sourceLabel = source;
        }

        const chunks = chunkText(text);
        if (chunks.length === 0) {
          return { content: [{ type: 'text', text: 'No se extrajo texto del documento.' }], isError: true };
        }

        db.deleteDocument(sourceLabel);

        let embedded = 0;
        for (let i = 0; i < chunks.length; i++) {
          const id = db.addDocumentChunk(sourceLabel, suggestedTitle, i, chunks[i]);
          try {
            const vector = await embed(chunks[i]);
            db.setDocumentChunkEmbedding(id, vector);
            embedded++;
          } catch {
            // El chunk queda sin embedding y no será recuperable por docs_search hasta reintentar.
          }
        }

        return {
          content: [{
            type: 'text',
            text: `Documento ingerido: "${suggestedTitle}" (${sourceLabel}). ${chunks.length} fragmentos, ${embedded} con embedding.`
          }]
        };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error al ingerir documento: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'docs_search',
    'Búsqueda semántica sobre documentos ingeridos previamente con docs_ingest; devuelve fragmentos con su fuente para citar',
    {
      query: z.string().describe('Pregunta o consulta'),
      limit: z.number().optional().describe('Número máximo de fragmentos a devolver (default 5)')
    },
    async ({ query, limit }) => {
      try {
        const queryVector = await embed(query);
        const results = db.searchDocumentChunksByVector(queryVector, limit || 5);
        return { content: [{ type: 'text', text: JSON.stringify(results, null, 2) }] };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error en búsqueda de documentos: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'docs_list',
    'Listar documentos ingeridos y cuántos fragmentos tiene cada uno',
    {},
    async () => {
      const docs = db.listDocuments();
      return { content: [{ type: 'text', text: JSON.stringify(docs, null, 2) }] };
    }
  );
}
