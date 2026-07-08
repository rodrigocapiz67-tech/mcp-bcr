import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { worldBankClient, WB_INDICATORS } from '../worldbank/client.js';

export function registerWorldBankTools(server: McpServer): void {
  server.tool(
    'worldbank_indicador',
    'Consultar un indicador del Banco Mundial para uno o más países (código ISO-2, ej: PE, CL, CO)',
    {
      countries: z.string().describe('Código(s) de país ISO-2 separados por coma (ej: PE,CL,CO)'),
      indicator: z.string().describe(`Código de indicador del Banco Mundial o nombre corto: ${Object.keys(WB_INDICATORS).join(', ')}`),
      startYear: z.number().optional().describe('Año inicial'),
      endYear: z.number().optional().describe('Año final')
    },
    async ({ countries, indicator, startYear, endYear }) => {
      try {
        const indicatorCode = (WB_INDICATORS as Record<string, string>)[indicator] || indicator;
        const countryCodes = countries.split(',').map((c) => c.trim()).filter(Boolean);
        const data = await worldBankClient.getIndicator(countryCodes, indicatorCode, { startYear, endYear });

        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error al consultar Banco Mundial: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );

  server.tool(
    'worldbank_comparar_paises',
    'Comparar el último valor y tendencia de un indicador del Banco Mundial entre Perú y otros países',
    {
      indicator: z.string().describe(`Código de indicador del Banco Mundial o nombre corto: ${Object.keys(WB_INDICATORS).join(', ')}`),
      otherCountries: z.string().optional().describe('Países adicionales a comparar, ISO-2 separados por coma (default: Chile, Colombia, México)')
    },
    async ({ indicator, otherCountries }) => {
      try {
        const indicatorCode = (WB_INDICATORS as Record<string, string>)[indicator] || indicator;
        const others = (otherCountries || 'CL,CO,MX').split(',').map((c) => c.trim()).filter(Boolean);
        const countryCodes = ['PE', ...others];
        const currentYear = new Date().getFullYear();
        const data = await worldBankClient.getIndicator(countryCodes, indicatorCode, {
          startYear: currentYear - 10,
          endYear: currentYear
        });

        const byCountry = new Map<string, typeof data>();
        for (const row of data) {
          const list = byCountry.get(row.countryCode) || [];
          list.push(row);
          byCountry.set(row.countryCode, list);
        }

        const summary = Array.from(byCountry.entries()).map(([code, rows]) => {
          const sorted = rows.filter((r) => r.value !== null).sort((a, b) => Number(a.date) - Number(b.date));
          const latest = sorted[sorted.length - 1];
          const earliest = sorted[0];
          const trend =
            latest && earliest && earliest.value !== 0 && earliest.value !== null && latest.value !== null
              ? ((latest.value - earliest.value) / Math.abs(earliest.value)) * 100
              : null;

          return {
            countryCode: code,
            country: sorted[0]?.country ?? code,
            latestValue: latest?.value ?? null,
            latestYear: latest?.date ?? null,
            trendPct10y: trend
          };
        });

        return {
          content: [{ type: 'text', text: JSON.stringify({ indicator: indicatorCode, comparacion: summary }, null, 2) }]
        };
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error al comparar países: ${error instanceof Error ? error.message : 'Error desconocido'}`
          }],
          isError: true
        };
      }
    }
  );
}
