/**
 * World Bank Open Data API client (sin API key)
 * Docs: https://datahelpdesk.worldbank.org/knowledgebase/articles/889392
 */

const BASE_URL = 'https://api.worldbank.org/v2';

export const WB_INDICATORS = {
  PBI_CRECIMIENTO: 'NY.GDP.MKTP.KD.ZG',
  PBI_PER_CAPITA: 'NY.GDP.PCAP.CD',
  INFLACION: 'FP.CPI.TOTL.ZG',
  DESEMPLEO: 'SL.UEM.TOTL.ZS',
  CUENTA_CORRIENTE: 'BN.CAB.XOKA.GD.ZS',
  DEUDA_GOBIERNO: 'GC.DOD.TOTL.GD.ZS',
  TIPO_CAMBIO: 'PA.NUS.FCRF'
};

export const WB_COUNTRIES = {
  PERU: 'PE',
  CHILE: 'CL',
  COLOMBIA: 'CO',
  MEXICO: 'MX',
  BRASIL: 'BR',
  ARGENTINA: 'AR',
  ECUADOR: 'EC',
  BOLIVIA: 'BO',
  ESTADOS_UNIDOS: 'US',
  MUNDO: 'WLD'
};

export interface WBObservation {
  country: string;
  countryCode: string;
  indicator: string;
  date: string;
  value: number | null;
}

export class WorldBankClient {
  async getIndicator(
    countryCodes: string | string[],
    indicator: string,
    options: { startYear?: number; endYear?: number } = {}
  ): Promise<WBObservation[]> {
    const countries = Array.isArray(countryCodes) ? countryCodes.join(';') : countryCodes;
    let url = `${BASE_URL}/country/${countries}/indicator/${indicator}?format=json&per_page=1000`;

    if (options.startYear && options.endYear) {
      url += `&date=${options.startYear}:${options.endYear}`;
    }

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`World Bank API error: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as any;
    if (!Array.isArray(data) || data.length < 2 || !Array.isArray(data[1])) {
      return [];
    }

    return (data[1] as any[]).map((row) => ({
      country: row.country?.value ?? '',
      countryCode: row.countryiso3code ?? row.country?.id ?? '',
      indicator: row.indicator?.value ?? indicator,
      date: row.date,
      value: row.value === null || row.value === undefined ? null : Number(row.value)
    }));
  }

  searchIndicators(query: string): Array<{ code: string; description: string }> {
    const lower = query.toLowerCase();
    return Object.entries(WB_INDICATORS)
      .map(([key, code]) => ({ code, description: key.replace(/_/g, ' ') }))
      .filter((i) => i.description.toLowerCase().includes(lower) || i.code.toLowerCase().includes(lower));
  }
}

export const worldBankClient = new WorldBankClient();
