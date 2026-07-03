#!/usr/bin/env node

import { startServer } from './server.js';

async function main() {
  try {
    await startServer();
    console.error('MCP AI Database Server running on stdio');
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

main();
