/**
 * BCRP API Client
 * Banco Central de Reserva del Perú
 * API: https://estadisticas.bcrp.gob.pe/estadisticas/series/api/
 */

import type { DatabaseManager } from '../db/manager.js';

export interface BCRPSeries {
  config: {
    title: string;
    series: Array<{
      name: string;
      dec: string;
    }>;
  };
  periods: Array<{
    name: string;
    values: string[];
  }>;
}

export interface BCRPOptions {
  format?: 'json' | 'csv' | 'xml' | 'html';
  startDate?: string; // Format: YYYY-M (e.g., 2024-1)
  endDate?: string;
  language?: 'esp' | 'ing';
}

const BASE_URL = 'https://estadisticas.bcrp.gob.pe/estadisticas/series/api';

// Series codes del BCRP (series activas)
export const BCRP_SERIES = {
  // Tipo de Cambio
  TC_PROMEDIO: 'PD04645PD', // Tipo de cambio cierre compra (S/ por US$)
  TC_VENTA: 'PD04645PD',    // Tipo de cambio venta
  
  // Inflación
  IPC_MENSUAL: 'PN02537MA', // IPC variación mensual
  IPC_ANUAL: 'PN02538MA',   // IPC variación anual acumulada
  
  // PBI
  PBI_TRIMESTRAL: 'PN02521PA', // PBI trimestral variación interanual
  PBI_SECTORIAL: 'PN31279AA',  // PBI por sectores
  
  // Tasas de Interés
  TASAS_CORTO_PLAZO: 'PD05462PM', // Tasa interbancaria corto plazo
  TASAS_LARGO_PLAZO: 'PD05466PM', // Tasa interbancaria largo plazo
  
  // Reservas Internacionales
  RESERVAS: 'PD04662PM', // Reservas internacionales netas
  
  // Moneda y Crédito
  M1: 'PN02525AM', // Agregado monetario M1
  M2: 'PN02526AM', // Agregado monetario M2
  CREDITO: 'PN02528AM', // Crédito al sector privado
  
  // Balanza Comercial
  EXPORTACIONES: 'PD04579XD', // Exportaciones FOB
  IMPORTACIONES: 'PD04580XD', // Importaciones FOB
  
  // Empleo
  DESEMPLEO: 'PN08831PM', // Tasa de desempleo
};

export class BCRPClient {
  private baseUrl: string;

  constructor() {
    this.baseUrl = BASE_URL;
  }

  /**
   * Consultar una o más series del BCRP
   */
  async getSeries(
    seriesCodes: string | string[],
    options: BCRPOptions = {}
  ): Promise<BCRPSeries> {
    const codes = Array.isArray(seriesCodes) ? seriesCodes.join('-') : seriesCodes;
    const format = options.format || 'json';
    const language = options.language || 'esp';
    
    let url = `${this.baseUrl}/${codes}/${format}`;
    
    if (options.startDate && options.endDate) {
      url += `/${options.startDate}/${options.endDate}`;
    } else if (options.startDate) {
      url += `/${options.startDate}`;
    }
    
    // El parámetro de idioma causaba error 404 en la API actual
    // Se omite y la API usa español por defecto

    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`BCRP API error: ${response.status} ${response.statusText}`);
    }

    const text = await response.text();
    
    // La API del BCRP a veces incluye errores PHP al final del JSON
    // Necesitamos limpiar la respuesta antes de parsear
    let cleanJson = text;
    const phpErrorIndex = text.indexOf('<br />');
    if (phpErrorIndex > 0) {
      cleanJson = text.substring(0, phpErrorIndex).trim();
    }
    
    // Encontrar el último cierre de llave
    const lastBraceIndex = cleanJson.lastIndexOf('}');
    if (lastBraceIndex > 0) {
      cleanJson = cleanJson.substring(0, lastBraceIndex + 1);
    }
    
    const data = JSON.parse(cleanJson);
    return this.parseResponse(data);
  }

  /**
   * Obtener datos de tipo de cambio
   */
  async getTipoCambio(startDate?: string, endDate?: string): Promise<BCRPSeries> {
    return this.getSeries(BCRP_SERIES.TC_PROMEDIO, { startDate, endDate });
  }

  /**
   * Obtener datos de inflación
   */
  async getInflacion(startDate?: string, endDate?: string): Promise<BCRPSeries> {
    return this.getSeries(BCRP_SERIES.IPC_ANUAL, { startDate, endDate });
  }

  /**
   * Obtener datos de PBI
   */
  async getPBI(startDate?: string, endDate?: string): Promise<BCRPSeries> {
    return this.getSeries(BCRP_SERIES.PBI_TRIMESTRAL, { startDate, endDate });
  }

  /**
   * Obtener tasas de interés
   */
  async getTasasInteres(startDate?: string, endDate?: string): Promise<BCRPSeries> {
    return this.getSeries(BCRP_SERIES.TASAS_CORTO_PLAZO, { startDate, endDate });
  }

  /**
   * Obtener reservas internacionales
   */
  async getReservas(startDate?: string, endDate?: string): Promise<BCRPSeries> {
    return this.getSeries(BCRP_SERIES.RESERVAS, { startDate, endDate });
  }

  /**
   * Consultar una serie usando caché local en SQLite.
   * Solo cachea series individuales (sin "-"). Si se piden fechas específicas,
   * siempre consulta la API en vivo (para no arriesgar recortar el rango pedido)
   * pero de todos modos actualiza el caché con lo recibido.
   */
  async getSeriesCached(
    code: string,
    options: BCRPOptions,
    db: DatabaseManager,
    ttlMs: number = 6 * 60 * 60 * 1000
  ): Promise<BCRPSeries> {
    const isSingleSeries = !code.includes('-');
    const wantsLatest = !options.startDate && !options.endDate;

    if (isSingleSeries && wantsLatest) {
      const meta = db.getSeriesMeta(code);
      if (meta && Date.now() - meta.fetchedAt < ttlMs) {
        const observations = db.getObservations(code);
        if (observations.length > 0) {
          return {
            config: { title: meta.title, series: [{ name: code, dec: '' }] },
            periods: observations.map((o) => ({ name: o.period, values: [o.value === null ? 'n.d.' : String(o.value)] }))
          };
        }
      }
    }

    const data = await this.getSeries(code, options);

    if (isSingleSeries && data.periods.length > 0) {
      const title = data.config?.title || code;
      db.upsertSeriesObservations(code, title, data.periods.map((p) => ({ period: p.name, value: p.values[0] })));
    }

    return data;
  }

  /**
   * Obtener datos de múltiples series
   */
  async getMultipleSeries(
    seriesList: Array<{ code: string; name: string }>,
    startDate?: string,
    endDate?: string
  ): Promise<Record<string, BCRPSeries>> {
    const results: Record<string, BCRPSeries> = {};
    
    const codes = seriesList.map(s => s.code).join('-');
    const data = await this.getSeries(codes, { startDate, endDate });
    
    for (const series of seriesList) {
      results[series.name] = data;
    }
    
    return results;
  }

  /**
   * Buscar series por nombre o descripción
   */
  searchSeries(query: string): Array<{ code: string; description: string }> {
    const allSeries = Object.entries(BCRP_SERIES).map(([key, code]) => ({
      code,
      description: key.replace(/_/g, ' ')
    }));
    
    return allSeries.filter(s => 
      s.description.toLowerCase().includes(query.toLowerCase()) ||
      s.code.toLowerCase().includes(query.toLowerCase())
    );
  }

  private parseResponse(data: any): BCRPSeries {
    // La API del BCRP retorna: { config: {...}, periods: [...] }
    if (data && data.config && data.periods) {
      return {
        config: data.config,
        periods: data.periods
      };
    }
    
    return {
      config: { title: '', series: [] },
      periods: []
    };
  }
}

export const bcrpClient = new BCRPClient();
