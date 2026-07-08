import Database from 'better-sqlite3';
import { join } from 'path';
import { homedir } from 'os';
import { embed, cosineSimilarity, vectorToBuffer, bufferToVector } from '../embeddings/embedder.js';

export class DatabaseManager {
  private db: Database.Database;

  constructor(dbPath?: string) {
    const defaultPath = join(homedir(), '.mcp-ai-database', 'data.db');
    this.db = new Database(dbPath || defaultPath);
    this.initialize();
  }

  private initialize(): void {
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS context (
        id TEXT PRIMARY KEY,
        key TEXT NOT NULL UNIQUE,
        value TEXT NOT NULL,
        metadata TEXT DEFAULT '{}',
        created_at INTEGER DEFAULT (unixepoch()),
        updated_at INTEGER DEFAULT (unixepoch())
      );

      CREATE TABLE IF NOT EXISTS memory (
        id TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        type TEXT DEFAULT 'episodic',
        tags TEXT DEFAULT '[]',
        embedding BLOB,
        created_at INTEGER DEFAULT (unixepoch()),
        accessed_at INTEGER DEFAULT (unixepoch()),
        access_count INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS graph_nodes (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        properties TEXT DEFAULT '{}',
        created_at INTEGER DEFAULT (unixepoch())
      );

      CREATE TABLE IF NOT EXISTS graph_edges (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL,
        target_id TEXT NOT NULL,
        relation TEXT NOT NULL,
        properties TEXT DEFAULT '{}',
        created_at INTEGER DEFAULT (unixepoch()),
        FOREIGN KEY (source_id) REFERENCES graph_nodes(id) ON DELETE CASCADE,
        FOREIGN KEY (target_id) REFERENCES graph_nodes(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS bcrp_observations (
        series_code TEXT NOT NULL,
        period TEXT NOT NULL,
        value REAL,
        PRIMARY KEY (series_code, period)
      );

      CREATE TABLE IF NOT EXISTS bcrp_series_meta (
        series_code TEXT PRIMARY KEY,
        title TEXT,
        last_period TEXT,
        fetched_at INTEGER DEFAULT (unixepoch())
      );

      CREATE TABLE IF NOT EXISTS document_chunks (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL,
        title TEXT,
        chunk_index INTEGER NOT NULL,
        content TEXT NOT NULL,
        embedding BLOB,
        created_at INTEGER DEFAULT (unixepoch())
      );

      CREATE INDEX IF NOT EXISTS idx_context_key ON context(key);
      CREATE INDEX IF NOT EXISTS idx_memory_type ON memory(type);
      CREATE INDEX IF NOT EXISTS idx_memory_tags ON memory(tags);
      CREATE INDEX IF NOT EXISTS idx_graph_source ON graph_edges(source_id);
      CREATE INDEX IF NOT EXISTS idx_graph_target ON graph_edges(target_id);
      CREATE INDEX IF NOT EXISTS idx_graph_relation ON graph_edges(relation);
      CREATE INDEX IF NOT EXISTS idx_bcrp_obs_code ON bcrp_observations(series_code);
      CREATE INDEX IF NOT EXISTS idx_document_chunks_source ON document_chunks(source);
    `);

    this.initializeFts();
  }

  private initializeFts(): void {
    const ftsExists = this.db
      .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='memory_fts'`)
      .get();

    this.db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(
        content, tags,
        content='memory', content_rowid='rowid',
        tokenize='porter unicode61 remove_diacritics 2'
      );

      CREATE TRIGGER IF NOT EXISTS memory_fts_ai AFTER INSERT ON memory BEGIN
        INSERT INTO memory_fts(rowid, content, tags) VALUES (new.rowid, new.content, new.tags);
      END;

      CREATE TRIGGER IF NOT EXISTS memory_fts_ad AFTER DELETE ON memory BEGIN
        INSERT INTO memory_fts(memory_fts, rowid, content, tags) VALUES('delete', old.rowid, old.content, old.tags);
      END;

      CREATE TRIGGER IF NOT EXISTS memory_fts_au AFTER UPDATE ON memory BEGIN
        INSERT INTO memory_fts(memory_fts, rowid, content, tags) VALUES('delete', old.rowid, old.content, old.tags);
        INSERT INTO memory_fts(rowid, content, tags) VALUES (new.rowid, new.content, new.tags);
      END;
    `);

    if (!ftsExists) {
      this.db.exec(`INSERT INTO memory_fts(memory_fts) VALUES('rebuild');`);
    }
  }

  getContext(key: string): { id: string; value: string; metadata: object } | null {
    const row = this.db.prepare('SELECT id, value, metadata FROM context WHERE key = ?').get(key) as any;
    if (!row) return null;
    return { id: row.id, value: row.value, metadata: JSON.parse(row.metadata) };
  }

  setContext(key: string, value: string, metadata: object = {}): string {
    const id = crypto.randomUUID();
    this.db.prepare(`
      INSERT INTO context (id, key, value, metadata) VALUES (?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = ?, metadata = ?, updated_at = unixepoch()
    `).run(id, key, value, JSON.stringify(metadata), value, JSON.stringify(metadata));
    return id;
  }

  deleteContext(key: string): boolean {
    const result = this.db.prepare('DELETE FROM context WHERE key = ?').run(key);
    return result.changes > 0;
  }

  listContext(pattern?: string): Array<{ key: string; value: string }> {
    if (pattern) {
      return this.db.prepare('SELECT key, value FROM context WHERE key LIKE ?').all(`%${pattern}%`) as any[];
    }
    return this.db.prepare('SELECT key, value FROM context').all() as any[];
  }

  addMemory(content: string, type: string = 'episodic', tags: string[] = []): string {
    const id = crypto.randomUUID();
    this.db.prepare(`
      INSERT INTO memory (id, content, type, tags) VALUES (?, ?, ?, ?)
    `).run(id, content, type, JSON.stringify(tags));
    return id;
  }

  /** Genera y persiste el embedding de una memoria. No lanza si el modelo no está disponible. */
  async embedMemory(id: string, content: string): Promise<void> {
    try {
      const vector = await embed(content);
      this.db.prepare('UPDATE memory SET embedding = ? WHERE id = ?').run(vectorToBuffer(vector), id);
    } catch (err) {
      console.error(`No se pudo generar embedding para la memoria ${id}:`, err instanceof Error ? err.message : err);
    }
  }

  private buildFtsQuery(query: string): string | null {
    const tokens = query
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => `"${t.replace(/"/g, '""')}"`);
    if (tokens.length === 0) return null;
    return tokens.join(' OR ');
  }

  private ftsSearch(query: string, limit: number): Array<{ id: string; content: string }> {
    const ftsQuery = this.buildFtsQuery(query);
    if (!ftsQuery) return [];
    try {
      return this.db.prepare(`
        SELECT m.id as id, m.content as content
        FROM memory_fts
        JOIN memory m ON m.rowid = memory_fts.rowid
        WHERE memory_fts MATCH ?
        ORDER BY bm25(memory_fts)
        LIMIT ?
      `).all(ftsQuery, limit) as any[];
    } catch {
      return [];
    }
  }

  /** Búsqueda semántica pura por coseno sobre los embeddings almacenados. */
  searchMemoryByVector(queryVector: Float32Array, limit: number = 10): Array<{ id: string; content: string; score: number }> {
    const rows = this.db.prepare('SELECT id, content, embedding FROM memory WHERE embedding IS NOT NULL').all() as any[];
    return rows
      .map((r) => ({
        id: r.id as string,
        content: r.content as string,
        score: cosineSimilarity(queryVector, bufferToVector(r.embedding as Buffer))
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  /**
   * Búsqueda híbrida: combina coincidencia por palabra clave (FTS5/bm25) con
   * similitud semántica (coseno de embeddings), fusionadas por Reciprocal Rank Fusion.
   */
  async searchMemory(query: string, limit: number = 10): Promise<Array<{ id: string; content: string; score: number }>> {
    if (!query || !query.trim()) {
      return this.getRecentMemories(limit).map((m) => ({ id: m.id, content: m.content, score: 1 }));
    }

    const candidateLimit = Math.max(limit * 3, 30);
    const ftsResults = this.ftsSearch(query, candidateLimit);

    let vectorResults: Array<{ id: string; content: string; score: number }> = [];
    try {
      const queryVector = await embed(query);
      vectorResults = this.searchMemoryByVector(queryVector, candidateLimit);
    } catch {
      vectorResults = [];
    }

    const k = 60;
    const combined = new Map<string, { id: string; content: string; score: number }>();

    ftsResults.forEach((r, idx) => {
      const rrf = 1 / (k + idx + 1);
      const existing = combined.get(r.id);
      if (existing) existing.score += rrf;
      else combined.set(r.id, { id: r.id, content: r.content, score: rrf });
    });

    vectorResults.forEach((r, idx) => {
      const rrf = 1 / (k + idx + 1);
      const existing = combined.get(r.id);
      if (existing) existing.score += rrf;
      else combined.set(r.id, { id: r.id, content: r.content, score: rrf });
    });

    return Array.from(combined.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  getRecentMemories(limit: number = 10): Array<{ id: string; content: string; type: string; tags: string[] }> {
    const rows = this.db.prepare('SELECT id, content, type, tags FROM memory ORDER BY created_at DESC LIMIT ?').all(limit) as any[];
    return rows.map((r) => ({ id: r.id, content: r.content, type: r.type, tags: JSON.parse(r.tags) }));
  }

  getFrequentMemories(limit: number = 10): Array<{ id: string; content: string; type: string; tags: string[] }> {
    const rows = this.db.prepare('SELECT id, content, type, tags FROM memory ORDER BY access_count DESC, accessed_at DESC LIMIT ?').all(limit) as any[];
    return rows.map((r) => ({ id: r.id, content: r.content, type: r.type, tags: JSON.parse(r.tags) }));
  }

  findMemoriesByTag(tag: string): Array<{ id: string; content: string; type: string; tags: string[] }> {
    const rows = this.db.prepare(`
      SELECT id, content, type, tags FROM memory
      WHERE EXISTS (SELECT 1 FROM json_each(memory.tags) WHERE json_each.value = ?)
    `).all(tag) as any[];
    return rows.map((r) => ({ id: r.id, content: r.content, type: r.type, tags: JSON.parse(r.tags) }));
  }

  getMemory(id: string): { id: string; content: string; type: string; tags: string[] } | null {
    const row = this.db.prepare('SELECT id, content, type, tags FROM memory WHERE id = ?').get(id) as any;
    if (!row) return null;
    return { id: row.id, content: row.content, type: row.type, tags: JSON.parse(row.tags) };
  }

  updateMemoryAccess(id: string): void {
    this.db.prepare(`
      UPDATE memory SET accessed_at = unixepoch(), access_count = access_count + 1 WHERE id = ?
    `).run(id);
  }

  deleteMemory(id: string): boolean {
    const result = this.db.prepare('DELETE FROM memory WHERE id = ?').run(id);
    return result.changes > 0;
  }

  addNode(type: string, properties: object = {}): string {
    const id = crypto.randomUUID();
    this.db.prepare('INSERT INTO graph_nodes (id, type, properties) VALUES (?, ?, ?)').run(id, type, JSON.stringify(properties));
    return id;
  }

  getNode(id: string): { id: string; type: string; properties: object } | null {
    const row = this.db.prepare('SELECT id, type, properties FROM graph_nodes WHERE id = ?').get(id) as any;
    if (!row) return null;
    return { id: row.id, type: row.type, properties: JSON.parse(row.properties) };
  }

  findNodesByType(type: string): Array<{ id: string; type: string; properties: object }> {
    const rows = this.db.prepare('SELECT id, type, properties FROM graph_nodes WHERE type = ?').all(type) as any[];
    return rows.map((r) => ({ id: r.id, type: r.type, properties: JSON.parse(r.properties) }));
  }

  deleteNode(id: string): boolean {
    this.db.prepare('DELETE FROM graph_edges WHERE source_id = ? OR target_id = ?').run(id, id);
    const result = this.db.prepare('DELETE FROM graph_nodes WHERE id = ?').run(id);
    return result.changes > 0;
  }

  addEdge(sourceId: string, targetId: string, relation: string, properties: object = {}): string {
    const id = crypto.randomUUID();
    this.db.prepare(`
      INSERT INTO graph_edges (id, source_id, target_id, relation, properties) VALUES (?, ?, ?, ?, ?)
    `).run(id, sourceId, targetId, relation, JSON.stringify(properties));
    return id;
  }

  getEdges(nodeId: string, direction: 'outgoing' | 'incoming' | 'both' = 'both'): Array<{ id: string; source: string; target: string; relation: string }> {
    if (direction === 'outgoing') {
      return this.db.prepare('SELECT id, source_id as source, target_id as target, relation FROM graph_edges WHERE source_id = ?').all(nodeId) as any[];
    } else if (direction === 'incoming') {
      return this.db.prepare('SELECT id, source_id as source, target_id as target, relation FROM graph_edges WHERE target_id = ?').all(nodeId) as any[];
    }
    return this.db.prepare('SELECT id, source_id as source, target_id as target, relation FROM graph_edges WHERE source_id = ? OR target_id = ?').all(nodeId, nodeId) as any[];
  }

  findEdgesByRelation(relation: string): Array<{ id: string; source: string; target: string; relation: string }> {
    return this.db.prepare('SELECT id, source_id as source, target_id as target, relation FROM graph_edges WHERE relation = ?').all(relation) as any[];
  }

  findPath(startId: string, endId: string, maxDepth: number = 5): string[] | null {
    const visited = new Set<string>();
    const queue: Array<{ id: string; path: string[] }> = [{ id: startId, path: [startId] }];
    visited.add(startId);

    while (queue.length > 0) {
      const { id, path } = queue.shift()!;

      if (id === endId) return path;
      if (path.length > maxDepth) continue;

      const edges = this.getEdges(id, 'outgoing');
      for (const edge of edges) {
        if (!visited.has(edge.target)) {
          visited.add(edge.target);
          queue.push({ id: edge.target, path: [...path, edge.target] });
        }
      }
    }

    return null;
  }

  /** Guarda/actualiza observaciones de una serie BCRP y su metadata de caché. */
  upsertSeriesObservations(code: string, title: string, periods: Array<{ period: string; value: string }>): void {
    const insert = this.db.prepare(`
      INSERT INTO bcrp_observations (series_code, period, value) VALUES (?, ?, ?)
      ON CONFLICT(series_code, period) DO UPDATE SET value = excluded.value
    `);
    const tx = this.db.transaction((rows: Array<{ period: string; value: string }>) => {
      for (const row of rows) {
        const numeric = parseFloat(row.value);
        insert.run(code, row.period, Number.isNaN(numeric) ? null : numeric);
      }
    });
    tx(periods);

    const lastPeriod = periods.length > 0 ? periods[periods.length - 1].period : null;
    this.db.prepare(`
      INSERT INTO bcrp_series_meta (series_code, title, last_period, fetched_at) VALUES (?, ?, ?, unixepoch())
      ON CONFLICT(series_code) DO UPDATE SET title = excluded.title, last_period = excluded.last_period, fetched_at = unixepoch()
    `).run(code, title, lastPeriod);
  }

  getSeriesMeta(code: string): { title: string; lastPeriod: string | null; fetchedAt: number } | null {
    const row = this.db.prepare('SELECT title, last_period, fetched_at FROM bcrp_series_meta WHERE series_code = ?').get(code) as any;
    if (!row) return null;
    return { title: row.title, lastPeriod: row.last_period, fetchedAt: row.fetched_at * 1000 };
  }

  /** El formato de período del BCRP varía por serie; devolvemos todo lo cacheado en orden de inserción. */
  getObservations(code: string): Array<{ period: string; value: number | null }> {
    const rows = this.db.prepare('SELECT period, value FROM bcrp_observations WHERE series_code = ? ORDER BY rowid ASC').all(code) as any[];
    return rows.map((r) => ({ period: r.period, value: r.value }));
  }

  addDocumentChunk(source: string, title: string, chunkIndex: number, content: string): string {
    const id = crypto.randomUUID();
    this.db.prepare(`
      INSERT INTO document_chunks (id, source, title, chunk_index, content) VALUES (?, ?, ?, ?, ?)
    `).run(id, source, title, chunkIndex, content);
    return id;
  }

  setDocumentChunkEmbedding(id: string, vector: Float32Array): void {
    this.db.prepare('UPDATE document_chunks SET embedding = ? WHERE id = ?').run(vectorToBuffer(vector), id);
  }

  searchDocumentChunksByVector(
    queryVector: Float32Array,
    limit: number = 5
  ): Array<{ id: string; source: string; title: string; chunkIndex: number; content: string; score: number }> {
    const rows = this.db.prepare(`
      SELECT id, source, title, chunk_index, content, embedding FROM document_chunks WHERE embedding IS NOT NULL
    `).all() as any[];

    return rows
      .map((r) => ({
        id: r.id as string,
        source: r.source as string,
        title: r.title as string,
        chunkIndex: r.chunk_index as number,
        content: r.content as string,
        score: cosineSimilarity(queryVector, bufferToVector(r.embedding as Buffer))
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  listDocuments(): Array<{ source: string; title: string; chunkCount: number }> {
    return this.db.prepare(`
      SELECT source, title, COUNT(*) as chunkCount FROM document_chunks GROUP BY source, title
    `).all() as any[];
  }

  deleteDocument(source: string): number {
    const result = this.db.prepare('DELETE FROM document_chunks WHERE source = ?').run(source);
    return result.changes;
  }

  getAllMemoryContents(): Array<{ id: string; content: string }> {
    return this.db.prepare('SELECT id, content FROM memory').all() as any[];
  }

  getAllDocumentChunkContents(): Array<{ id: string; content: string }> {
    return this.db.prepare('SELECT id, content FROM document_chunks').all() as any[];
  }

  /** Modelo de embeddings usado para lo ya indexado (guardado en `context`). null si nunca se registró. */
  getEmbeddingModelMarker(): string | null {
    return this.getContext('system.embedding_model')?.value ?? null;
  }

  setEmbeddingModelMarker(model: string): void {
    this.setContext('system.embedding_model', model);
  }

  close(): void {
    this.db.close();
  }
}
