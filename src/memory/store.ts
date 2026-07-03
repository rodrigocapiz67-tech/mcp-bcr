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

  store(content: string, type: MemoryEntry['type'] = 'episodic', tags: string[] = []): string {
    return this.db.addMemory(content, type, tags);
  }

  recall(query: string, limit: number = 10): MemoryEntry[] {
    const results = this.db.searchMemory(query, limit);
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
    const memories = this.db.searchMemory(tag, 100);
    const entries: MemoryEntry[] = [];
    
    for (const r of memories) {
      const memory = this.db.getMemory(r.id);
      if (memory && memory.tags.includes(tag)) {
        entries.push({
          id: r.id,
          content: memory.content,
          type: memory.type as MemoryEntry['type'],
          tags: memory.tags
        });
      }
    }
    
    return entries;
  }

  findSimilar(content: string, limit: number = 5): MemoryEntry[] {
    return this.recall(content, limit);
  }

  getRecent(limit: number = 10): MemoryEntry[] {
    const results = this.db.searchMemory('', limit);
    const entries: MemoryEntry[] = [];
    
    for (const r of results) {
      const memory = this.db.getMemory(r.id);
      if (memory) {
        entries.push({
          id: r.id,
          content: memory.content,
          type: memory.type as MemoryEntry['type'],
          tags: memory.tags
        });
      }
    }
    
    return entries;
  }

  getFrequent(limit: number = 10): MemoryEntry[] {
    const results = this.db.searchMemory('', limit);
    const entries: MemoryEntry[] = [];
    
    for (const r of results) {
      const memory = this.db.getMemory(r.id);
      if (memory) {
        entries.push({
          id: r.id,
          content: memory.content,
          type: memory.type as MemoryEntry['type'],
          tags: memory.tags
        });
      }
    }
    
    return entries;
  }
}
