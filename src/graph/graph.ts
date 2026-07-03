import { DatabaseManager } from '../db/manager.js';

export interface GraphNode {
  id: string;
  type: string;
  properties: Record<string, any>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  properties?: Record<string, any>;
}

export class KnowledgeGraph {
  constructor(private db: DatabaseManager) {}

  addNode(type: string, properties: Record<string, any> = {}): string {
    return this.db.addNode(type, properties);
  }

  getNode(id: string): GraphNode | null {
    return this.db.getNode(id);
  }

  addEdge(sourceId: string, targetId: string, relation: string, properties: Record<string, any> = {}): string {
    const source = this.db.getNode(sourceId);
    const target = this.db.getNode(targetId);
    
    if (!source || !target) {
      throw new Error('Source or target node not found');
    }
    
    return this.db.addEdge(sourceId, targetId, relation, properties);
  }

  getEdges(nodeId: string, direction: 'outgoing' | 'incoming' | 'both' = 'both'): GraphEdge[] {
    return this.db.getEdges(nodeId, direction);
  }

  findPath(startId: string, endId: string, maxDepth: number = 5): GraphNode[] | null {
    const pathIds = this.db.findPath(startId, endId, maxDepth);
    if (!pathIds) return null;
    
    return pathIds.map(id => this.db.getNode(id)).filter((n): n is GraphNode => n !== null);
  }

  getNeighbors(nodeId: string, depth: number = 1): GraphNode[] {
    const visited = new Set<string>();
    const queue: Array<{ id: string; level: number }> = [{ id: nodeId, level: 0 }];
    visited.add(nodeId);
    const neighbors: GraphNode[] = [];

    while (queue.length > 0) {
      const { id, level } = queue.shift()!;
      
      if (level >= depth) continue;

      const edges = this.db.getEdges(id, 'outgoing');
      for (const edge of edges) {
        if (!visited.has(edge.target)) {
          visited.add(edge.target);
          const node = this.db.getNode(edge.target);
          if (node) {
            neighbors.push(node);
            queue.push({ id: edge.target, level: level + 1 });
          }
        }
      }
    }

    return neighbors;
  }

  findByType(type: string): GraphNode[] {
    const nodes = this.db.searchMemory(type, 1000);
    return nodes
      .map(n => this.db.getNode(n.id))
      .filter((n): n is GraphNode => n !== null && n.type === type);
  }

  findByRelation(relation: string): GraphEdge[] {
    const edges = this.db.getEdges('', 'both');
    return edges.filter(e => e.relation === relation);
  }

  getSubgraph(nodeId: string, depth: number = 2): { nodes: GraphNode[]; edges: GraphEdge[] } {
    const nodes = this.getNeighbors(nodeId, depth);
    nodes.unshift(this.db.getNode(nodeId)!);
    
    const nodeIds = new Set(nodes.map(n => n.id));
    const edges = this.db.getEdges(nodeId, 'both').filter(e => 
      nodeIds.has(e.source) && nodeIds.has(e.target)
    );

    return { nodes, edges };
  }

  removeNode(id: string): boolean {
    const node = this.db.getNode(id);
    if (!node) return false;
    
    const edges = this.db.getEdges(id, 'both');
    for (const edge of edges) {
      this.db.deleteContext(edge.id);
    }
    
    return this.db.deleteContext(id);
  }
}
