import pdfParse from 'pdf-parse';

export function chunkText(text: string, maxChars: number = 1000, overlap: number = 150): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length === 0) return [];

  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length) {
    const end = Math.min(start + maxChars, normalized.length);
    chunks.push(normalized.slice(start, end).trim());
    if (end === normalized.length) break;
    start = end - overlap;
  }
  return chunks.filter(Boolean);
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export async function fetchDocumentText(source: string): Promise<{ text: string; suggestedTitle: string }> {
  const response = await fetch(source);
  if (!response.ok) {
    throw new Error(`No se pudo descargar ${source}: ${response.status} ${response.statusText}`);
  }

  const contentType = response.headers.get('content-type') || '';
  const buffer = Buffer.from(await response.arrayBuffer());

  if (contentType.includes('pdf') || source.toLowerCase().endsWith('.pdf')) {
    const parsed = await pdfParse(buffer);
    return { text: parsed.text, suggestedTitle: parsed.info?.Title || source };
  }

  const raw = buffer.toString('utf-8');
  if (contentType.includes('html')) {
    const titleMatch = raw.match(/<title>([\s\S]*?)<\/title>/i);
    return { text: stripHtml(raw), suggestedTitle: titleMatch ? titleMatch[1].trim() : source };
  }

  return { text: raw, suggestedTitle: source };
}
