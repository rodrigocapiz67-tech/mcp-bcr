import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { DatabaseManager } from '../db/manager.js';
import { Observation, pctChange, movingAverage, mean, stdDev, correlation, linearRegression, forecast, deflate } from '../analysis/stats.js';

function requireObservations(db: DatabaseManager, code: string): Observation[] {
  const observations = db.getObservations(code);
  if (observations.length === 0) {
    throw new Error(`No hay datos cacheados para la serie ${code}. Consulta primero alguna herramienta BCRP (ej: bcrp_get_series) para poblar el caché.`);
  }
  return observations;
}

export function registerAnalysisTools(server: McpServer, db: DatabaseManager): void {
  server.tool(
    'bcrp_estadisticas',
    'Calcular estadísticas descriptivas (variación %, media móvil, desviación estándar) sobre una serie BCRP cacheada localmente',
    {
      code: z.string().describe('Código de serie BCRP'),
      movingAverageWindow: z.number().optional().describe('Ventana para media móvil (default 3)'),
      pctChangePeriods: z.number().optional().describe('Períodos hacia atrás para variación % (default 1)')
    },
    async ({ code, movingAverageWindow, pctChangePeriods }) => {
      try {
        const observations = requireObservations(db, code);
        const values = observations.filter((o) => o.value !== null).map((o) => o.value as number);

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              code,
              n: values.length,
              mean: mean(values),
              stdDev: stdDev(values),
              pctChange: pctChange(observations, pctChangePeriods || 1).slice(-12),
              movingAverage: movingAverage(observations, movingAverageWindow || 3).slice(-12)
            }, null, 2)
          }]
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: error instanceof Error ? error.message : 'Error desconocido' }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'bcrp_correlacion',
    'Calcular la correlación de Pearson entre dos series BCRP cacheadas localmente',
    {
      codeA: z.string().describe('Código de la primera serie BCRP'),
      codeB: z.string().describe('Código de la segunda serie BCRP')
    },
    async ({ codeA, codeB }) => {
      try {
        const seriesA = requireObservations(db, codeA);
        const seriesB = requireObservations(db, codeB);
        const result = correlation(seriesA, seriesB);

        return {
          content: [{ type: 'text', text: JSON.stringify({ codeA, codeB, ...result }, null, 2) }]
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: error instanceof Error ? error.message : 'Error desconocido' }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'bcrp_proyeccion',
    'Proyectar una serie BCRP cacheada localmente mediante regresión lineal simple',
    {
      code: z.string().describe('Código de serie BCRP'),
      periodosAdelante: z.number().optional().describe('Cantidad de períodos futuros a proyectar (default 3)')
    },
    async ({ code, periodosAdelante }) => {
      try {
        const observations = requireObservations(db, code);
        const regression = linearRegression(observations);
        if (!regression) {
          return { content: [{ type: 'text', text: `No hay suficientes datos numéricos en ${code} para proyectar.` }] };
        }
        const projected = forecast(observations, periodosAdelante || 3);

        return {
          content: [{ type: 'text', text: JSON.stringify({ code, regresion: regression, proyeccion: projected }, null, 2) }]
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: error instanceof Error ? error.message : 'Error desconocido' }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'bcrp_deflactar',
    'Ajustar una serie nominal por un índice de precios de nivel (deflactar a valores reales). Ambas series deben estar cacheadas localmente',
    {
      nominalCode: z.string().describe('Código de la serie nominal a deflactar'),
      indiceCode: z.string().describe('Código de la serie de índice de precios (nivel, no tasa de variación)'),
      baseValue: z.number().optional().describe('Valor base del índice (default 100)')
    },
    async ({ nominalCode, indiceCode, baseValue }) => {
      try {
        const nominal = requireObservations(db, nominalCode);
        const indice = requireObservations(db, indiceCode);
        const result = deflate(nominal, indice, baseValue || 100);

        return {
          content: [{ type: 'text', text: JSON.stringify({ nominalCode, indiceCode, real: result }, null, 2) }]
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: error instanceof Error ? error.message : 'Error desconocido' }],
          isError: true
        };
      }
    }
  );
}
