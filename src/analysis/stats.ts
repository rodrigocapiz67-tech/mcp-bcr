export interface Observation {
  period: string;
  value: number | null;
}

interface CleanObservation {
  period: string;
  value: number;
}

function cleanSeries(series: Observation[]): CleanObservation[] {
  return series.filter((o): o is CleanObservation => o.value !== null && !Number.isNaN(o.value));
}

export function mean(values: number[]): number {
  if (values.length === 0) return NaN;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  const variance = values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function pctChange(series: Observation[], periodsBack: number = 1): Array<{ period: string; pctChange: number | null }> {
  const clean = cleanSeries(series);
  return clean.map((o, idx) => {
    if (idx < periodsBack) return { period: o.period, pctChange: null };
    const prev = clean[idx - periodsBack].value;
    if (prev === 0) return { period: o.period, pctChange: null };
    return { period: o.period, pctChange: ((o.value - prev) / Math.abs(prev)) * 100 };
  });
}

export function movingAverage(series: Observation[], window: number = 3): Array<{ period: string; average: number | null }> {
  const clean = cleanSeries(series);
  return clean.map((o, idx) => {
    if (idx < window - 1) return { period: o.period, average: null };
    const slice = clean.slice(idx - window + 1, idx + 1).map((s) => s.value);
    return { period: o.period, average: mean(slice) };
  });
}

/** Correlación de Pearson entre dos series, alineadas por período (solo períodos presentes en ambas). */
export function correlation(seriesA: Observation[], seriesB: Observation[]): { n: number; r: number | null } {
  const mapB = new Map(cleanSeries(seriesB).map((o) => [o.period, o.value]));
  const paired: Array<[number, number]> = [];
  for (const a of cleanSeries(seriesA)) {
    const bVal = mapB.get(a.period);
    if (bVal !== undefined) paired.push([a.value, bVal]);
  }

  const n = paired.length;
  if (n < 2) return { n, r: null };

  const xs = paired.map((p) => p[0]);
  const ys = paired.map((p) => p[1]);
  const mx = mean(xs);
  const my = mean(ys);

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    denX += (xs[i] - mx) ** 2;
    denY += (ys[i] - my) ** 2;
  }

  const den = Math.sqrt(denX * denY);
  return { n, r: den === 0 ? null : num / den };
}

export interface RegressionResult {
  slope: number;
  intercept: number;
  r2: number;
}

/** Regresión lineal simple sobre el índice temporal (0..n-1) de la serie. */
export function linearRegression(series: Observation[]): RegressionResult | null {
  const clean = cleanSeries(series);
  const n = clean.length;
  if (n < 2) return null;

  const xs = clean.map((_, i) => i);
  const ys = clean.map((o) => o.value);
  const mx = mean(xs);
  const my = mean(ys);

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }

  const slope = den === 0 ? 0 : num / den;
  const intercept = my - slope * mx;

  const predicted = xs.map((x) => slope * x + intercept);
  const ssRes = ys.reduce((sum, y, i) => sum + (y - predicted[i]) ** 2, 0);
  const ssTot = ys.reduce((sum, y) => sum + (y - my) ** 2, 0);
  const r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;

  return { slope, intercept, r2 };
}

export function forecast(series: Observation[], periodsAhead: number): Array<{ index: number; predicted: number }> {
  const reg = linearRegression(series);
  if (!reg) return [];

  const n = cleanSeries(series).length;
  const result: Array<{ index: number; predicted: number }> = [];
  for (let i = 1; i <= periodsAhead; i++) {
    const x = n - 1 + i;
    result.push({ index: x, predicted: reg.slope * x + reg.intercept });
  }
  return result;
}

/** Deflacta una serie nominal usando un índice de precios de nivel (no una tasa de variación). */
export function deflate(nominal: Observation[], priceIndex: Observation[], baseValue: number = 100): Array<{ period: string; realValue: number | null }> {
  const indexMap = new Map(cleanSeries(priceIndex).map((o) => [o.period, o.value]));
  return nominal.map((o) => {
    const idxVal = indexMap.get(o.period);
    if (o.value === null || idxVal === undefined || idxVal === 0) {
      return { period: o.period, realValue: null };
    }
    return { period: o.period, realValue: (o.value / idxVal) * baseValue };
  });
}
