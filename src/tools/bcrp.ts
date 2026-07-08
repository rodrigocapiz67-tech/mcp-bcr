import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { bcrpClient, BCRP_SERIES } from '../bcrp/client.js';
import { DatabaseManager } from '../db/manager.js';

export function registerBCRPTools(server: McpServer, db: DatabaseManager): void {
  server.tool(
    'bcrp_get_series',
    'Consultar series estadísticas del BCRP',
    {
      codes: z.string().describe('Código(s) de serie separados por guión (ej: PD04635XD o PN01270PM-PN01288PM)'),
      startDate: z.string().optional().describe('Fecha inicial formato YYYY-M (ej: 2024-1)'),
      endDate: z.string().optional().describe('Fecha final formato YYYY-M (ej: 2024-12)'),
      format: z.enum(['json', 'csv', 'xml']).optional().describe('Formato de salida')
    },
    async ({ codes, startDate, endDate, format }) => {
      try {
        const options = { startDate, endDate, format: format || 'json' as const };
        const data = codes.includes('-')
          ? await bcrpClient.getSeries(codes, options)
          : await bcrpClient.getSeriesCached(codes, options, db);
        
        // Almacenar en contexto para referencia futura
        db.setContext(`bcrp.cache.${codes}`, JSON.stringify(data), {
          timestamp: new Date().toISOString(),
          type: 'series'
        });
        
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(data, null, 2)
          }]
        };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error al consultar BCRP: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'bcrp_tipo_cambio',
    'Obtener tipo de cambio del BCRP (S/ por USD)',
    {
      startDate: z.string().optional().describe('Fecha inicial YYYY-M'),
      endDate: z.string().optional().describe('Fecha final YYYY-M')
    },
    async ({ startDate, endDate }) => {
      try {
        const data = await bcrpClient.getSeriesCached(BCRP_SERIES.TC_PROMEDIO, { startDate, endDate }, db);

        // Guardar en memoria
        const lastPeriods = data.periods.slice(-3);
        db.addMemory(
          `Tipo de cambio consultado: ${JSON.stringify(lastPeriods)}`,
          'episodic',
          ['bcrp', 'tipo_cambio', 'consulta']
        );
        
        return {
          content: [{
            type: 'text',
            text: `Tipo de Cambio (S/ por USD):\n\n${JSON.stringify(data, null, 2)}`
          }]
        };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error al obtener tipo de cambio: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'bcrp_inflacion',
    'Obtener datos de inflación del BCRP (IPC)',
    {
      startDate: z.string().optional().describe('Fecha inicial YYYY-M'),
      endDate: z.string().optional().describe('Fecha final YYYY-M')
    },
    async ({ startDate, endDate }) => {
      try {
        const data = await bcrpClient.getSeriesCached(BCRP_SERIES.IPC_ANUAL, { startDate, endDate }, db);

        db.addMemory(
          `Inflación consultada: ${JSON.stringify(data.periods.slice(-3))}`,
          'episodic',
          ['bcrp', 'inflacion', 'ipc', 'consulta']
        );
        
        return {
          content: [{
            type: 'text',
            text: `Inflación (IPC Anual %):\n\n${JSON.stringify(data, null, 2)}`
          }]
        };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error al obtener inflación: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'bcrp_pbi',
    'Obtener datos del PIB del BCRP',
    {
      startDate: z.string().optional().describe('Fecha inicial YYYY-M'),
      endDate: z.string().optional().describe('Fecha final YYYY-M')
    },
    async ({ startDate, endDate }) => {
      try {
        const data = await bcrpClient.getSeriesCached(BCRP_SERIES.PBI_TRIMESTRAL, { startDate, endDate }, db);

        db.addMemory(
          `PIB consultado: ${JSON.stringify(data.periods.slice(-3))}`,
          'episodic',
          ['bcrp', 'pbi', 'consulta']
        );
        
        return {
          content: [{
            type: 'text',
            text: `PIB (Variación interanual %):\n\n${JSON.stringify(data, null, 2)}`
          }]
        };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error al obtener PIB: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'bcrp_tasas_interes',
    'Obtener tasas de interés del BCRP',
    {
      startDate: z.string().optional().describe('Fecha inicial YYYY-M'),
      endDate: z.string().optional().describe('Fecha final YYYY-M')
    },
    async ({ startDate, endDate }) => {
      try {
        const data = await bcrpClient.getSeriesCached(BCRP_SERIES.TASAS_CORTO_PLAZO, { startDate, endDate }, db);

        db.addMemory(
          `Tasas de interés consultadas: ${JSON.stringify(data.periods.slice(-3))}`,
          'episodic',
          ['bcrp', 'tasas', 'interes', 'consulta']
        );
        
        return {
          content: [{
            type: 'text',
            text: `Tasas de Interés (%):\n\n${JSON.stringify(data, null, 2)}`
          }]
        };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error al obtener tasas: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'bcrp_reservas',
    'Obtener reservas internacionales del BCRP',
    {
      startDate: z.string().optional().describe('Fecha inicial YYYY-M'),
      endDate: z.string().optional().describe('Fecha final YYYY-M')
    },
    async ({ startDate, endDate }) => {
      try {
        const data = await bcrpClient.getSeriesCached(BCRP_SERIES.RESERVAS, { startDate, endDate }, db);

        db.addMemory(
          `Reservas internacionales consultadas: ${JSON.stringify(data.periods.slice(-3))}`,
          'episodic',
          ['bcrp', 'reservas', 'consulta']
        );
        
        return {
          content: [{
            type: 'text',
            text: `Reservas Internacionales (Millones USD):\n\n${JSON.stringify(data, null, 2)}`
          }]
        };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error al obtener reservas: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'bcrp_buscar_series',
    'Buscar series disponibles en el BCRP',
    {
      query: z.string().describe('Término de búsqueda (ej: tipo cambio, inflación, PIB)')
    },
    async ({ query }) => {
      const results = bcrpClient.searchSeries(query);
      
      return {
        content: [{
          type: 'text',
          text: `Series encontradas para "${query}":\n\n${results.map(r => 
            `- ${r.code}: ${r.description}`
          ).join('\n')}`
        }]
      };
    }
  );

  server.tool(
    'bcrp_series_disponibles',
    'Listar todas las series predefinidas del BCRP',
    {},
    async () => {
      const seriesList = Object.entries(BCRP_SERIES).map(([key, code]) => ({
        name: key,
        code,
        description: key.replace(/_/g, ' ')
      }));
      
      return {
        content: [{
          type: 'text',
          text: `Series predefinidas del BCRP:\n\n${seriesList.map(s =>
            `- ${s.code}: ${s.description}`
          ).join('\n')}\n\nCódigos adicionales disponibles en: https://estadisticas.bcrp.gob.pe/estadisticas/series/`
        }]
      };
    }
  );

  server.tool(
    'bcrp_historial',
    'Obtener el historial completo cacheado localmente de una serie BCRP, sin llamar a la red',
    {
      code: z.string().describe('Código de serie BCRP (ej: PD04645PD)')
    },
    async ({ code }) => {
      const meta = db.getSeriesMeta(code);
      const observations = db.getObservations(code);

      if (!meta || observations.length === 0) {
        return {
          content: [{
            type: 'text',
            text: `No hay datos cacheados para la serie ${code}. Consulta primero con bcrp_get_series u otra herramienta BCRP para poblar el caché.`
          }]
        };
      }

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            code,
            title: meta.title,
            lastPeriod: meta.lastPeriod,
            fetchedAt: new Date(meta.fetchedAt).toISOString(),
            observations
          }, null, 2)
        }]
      };
    }
  );
}
