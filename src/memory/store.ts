import { DatabaseManager } from '../db/manager.js';

export interface MemoryEntry {
  id: string;
  content: string;
  type: 'episodic' | 'semantic' | 'procedural';
  tags: string[];
  relevance?: number;
}

export class MemoryStore {
  constructor(private db: DatabaseManager) {}

  async store(content: string, type: MemoryEntry['type'] = 'episodic', tags: string[] = []): Promise<string> {
    const id = this.db.addMemory(content, type, tags);
    await this.db.embedMemory(id, content);
    return id;
  }

  async recall(query: string, limit: number = 10): Promise<MemoryEntry[]> {
    const results = await this.db.searchMemory(query, limit);
    const entries: MemoryEntry[] = [];

    for (const r of results) {
      const memory = this.db.getMemory(r.id);
      if (memory) {
        this.db.updateMemoryAccess(r.id);
        entries.push({
          id: r.id,
          content: memory.content,
          type: memory.type as MemoryEntry['type'],
          tags: memory.tags,
          relevance: r.score
        });
      }
    }

    return entries;
  }

  get(id: string): MemoryEntry | null {
    const memory = this.db.getMemory(id);
    if (!memory) return null;

    this.db.updateMemoryAccess(id);
    return {
      id: memory.id,
      content: memory.content,
      type: memory.type as MemoryEntry['type'],
      tags: memory.tags
    };
  }

  remove(id: string): boolean {
    return this.db.deleteMemory(id);
  }

  findByTag(tag: string): MemoryEntry[] {
    return this.db.findMemoriesByTag(tag).map((m) => ({
      id: m.id,
      content: m.content,
      type: m.type as MemoryEntry['type'],
      tags: m.tags
    }));
  }

  async findSimilar(content: string, limit: number = 5): Promise<MemoryEntry[]> {
    return this.recall(content, limit);
  }

  getRecent(limit: number = 10): MemoryEntry[] {
    return this.db.getRecentMemories(limit).map((m) => ({
      id: m.id,
      content: m.content,
      type: m.type as MemoryEntry['type'],
      tags: m.tags
    }));
  }

  getFrequent(limit: number = 10): MemoryEntry[] {
    return this.db.getFrequentMemories(limit).map((m) => ({
      id: m.id,
      content: m.content,
      type: m.type as MemoryEntry['type'],
      tags: m.tags
    }));
  }
}
