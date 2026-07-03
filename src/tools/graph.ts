import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { KnowledgeGraph } from '../graph/graph.js';

export function registerGraphTools(server: McpServer, graph: KnowledgeGraph): void {
  server.tool(
    'graph_add_node',
    'Add a node to the knowledge graph',
    {
      type: z.string().describe('Node type (e.g., person, concept, event)'),
      properties: z.record(z.any()).optional().describe('Node properties')
    },
    async ({ type, properties }) => {
      const id = graph.addNode(type, properties || {});
      return {
        content: [{
          type: 'text',
          text: `Node added successfully. ID: ${id}`
        }]
      };
    }
  );

  server.tool(
    'graph_get_node',
    'Get a node from the knowledge graph',
    { id: z.string().describe('Node ID') },
    async ({ id }) => {
      const node = graph.getNode(id);
      if (!node) {
        return { content: [{ type: 'text', text: `No node found with ID: ${id}` }] };
      }
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(node, null, 2)
        }]
      };
    }
  );

  server.tool(
    'graph_add_edge',
    'Add an edge between two nodes',
    {
      sourceId: z.string().describe('Source node ID'),
      targetId: z.string().describe('Target node ID'),
      relation: z.string().describe('Relationship type'),
      properties: z.record(z.any()).optional().describe('Edge properties')
    },
    async ({ sourceId, targetId, relation, properties }) => {
      const id = graph.addEdge(sourceId, targetId, relation, properties || {});
      return {
        content: [{
          type: 'text',
          text: `Edge added successfully. ID: ${id}`
        }]
      };
    }
  );

  server.tool(
    'graph_get_edges',
    'Get edges for a node',
    {
      nodeId: z.string().describe('Node ID'),
      direction: z.enum(['outgoing', 'incoming', 'both']).optional().describe('Edge direction')
    },
    async ({ nodeId, direction }) => {
      const edges = graph.getEdges(nodeId, direction || 'both');
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(edges, null, 2)
        }]
      };
    }
  );

  server.tool(
    'graph_find_path',
    'Find a path between two nodes',
    {
      startId: z.string().describe('Start node ID'),
      endId: z.string().describe('End node ID'),
      maxDepth: z.number().optional().describe('Maximum path depth')
    },
    async ({ startId, endId, maxDepth }) => {
      const path = graph.findPath(startId, endId, maxDepth || 5);
      if (!path) {
        return { content: [{ type: 'text', text: 'No path found between the nodes' }] };
      }
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(path, null, 2)
        }]
      };
    }
  );

  server.tool(
    'graph_get_neighbors',
    'Get neighboring nodes',
    {
      nodeId: z.string().describe('Node ID'),
      depth: z.number().optional().describe('Search depth')
    },
    async ({ nodeId, depth }) => {
      const neighbors = graph.getNeighbors(nodeId, depth || 1);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(neighbors, null, 2)
        }]
      };
    }
  );

  server.tool(
    'graph_find_by_type',
    'Find nodes by type',
    { type: z.string().describe('Node type to search for') },
    async ({ type }) => {
      const nodes = graph.findByType(type);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(nodes, null, 2)
        }]
      };
    }
  );

  server.tool(
    'graph_get_subgraph',
    'Get a subgraph around a node',
    {
      nodeId: z.string().describe('Center node ID'),
      depth: z.number().optional().describe('Subgraph depth')
    },
    async ({ nodeId, depth }) => {
      const subgraph = graph.getSubgraph(nodeId, depth || 2);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify(subgraph, null, 2)
        }]
      };
    }
  );
}
