import Database from 'better-sqlite3';
import { join } from 'path';
import { homedir } from 'os';

export class DatabaseManager {
  private db: Database.Database;
  private vectorIndex: Map<string, number[]> = new Map();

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

      CREATE INDEX IF NOT EXISTS idx_context_key ON context(key);
      CREATE INDEX IF NOT EXISTS idx_memory_type ON memory(type);
      CREATE INDEX IF NOT EXISTS idx_memory_tags ON memory(tags);
      CREATE INDEX IF NOT EXISTS idx_graph_source ON graph_edges(source_id);
      CREATE INDEX IF NOT EXISTS idx_graph_target ON graph_edges(target_id);
      CREATE INDEX IF NOT EXISTS idx_graph_relation ON graph_edges(relation);
    `);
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

  searchMemory(query: string, limit: number = 10): Array<{ id: string; content: string; score: number }> {
    const memories = this.db.prepare('SELECT id, content FROM memory').all() as any[];
    
    const scored = memories.map(m => ({
      id: m.id,
      content: m.content,
      score: this.calculateRelevance(query, m.content)
    }));

    return scored
      .filter(m => m.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  private calculateRelevance(query: string, content: string): number {
    const queryLower = query.toLowerCase();
    const contentLower = content.toLowerCase();
    
    if (contentLower.includes(queryLower)) return 1.0;
    
    const queryWords = queryLower.split(/\s+/);
    const contentWords = contentLower.split(/\s+/);
    
    let matches = 0;
    for (const word of queryWords) {
      if (contentWords.some(cw => cw.includes(word))) matches++;
    }
    
    return matches / queryWords.length;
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

  close(): void {
    this.db.close();
  }
}
