#!/usr/bin/env node

/**
 * Example usage of MCP AI Database Server
 * 
 * This script demonstrates how to use the MCP server tools.
 * Run with: node dist/example.js
 */

import { createServer } from './server.js';

async function example() {
  const server = createServer();
  
  console.log('MCP AI Database Server Example');
  console.log('==============================\n');
  
  // Example 1: Context operations
  console.log('1. Context Operations:');
  console.log('   - context_set: Store user preferences');
  console.log('   - context_get: Retrieve stored values');
  console.log('   - context_list: List all stored contexts');
  console.log('');
  
  // Example 2: Memory operations
  console.log('2. Memory Operations:');
  console.log('   - memory_store: Store episodic memories');
  console.log('   - memory_recall: Search memories by query');
  console.log('   - memory_find_by_tag: Find memories by category');
  console.log('');
  
  // Example 3: Knowledge Graph
  console.log('3. Knowledge Graph:');
  console.log('   - graph_add_node: Create entities (people, concepts)');
  console.log('   - graph_add_edge: Define relationships');
  console.log('   - graph_find_path: Discover connections');
  console.log('   - graph_get_subgraph: Get related nodes');
  console.log('');
  
  // Example 4: Vector Search
  console.log('4. Vector Search:');
  console.log('   - vector_search: Semantic content search');
  console.log('   - vector_similarity: Compare text similarity');
  console.log('');
  
  console.log('Server is ready to accept MCP connections via stdio.');
  console.log('Configure your MCP client to use this server.');
}

example().catch(console.error);
