# MCP AI Database Configuration Examples

## Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "ai-database": {
      "command": "node",
      "args": ["/path/to/mcp-ai-database/dist/index.js"]
    }
  }
}
```

## Cursor IDE

Add to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "ai-database": {
      "command": "node",
      "args": ["./mcp-ai-database/dist/index.js"],
      "env": {}
    }
  }
}
```

## Continue.dev

Add to `~/.continue/config.json`:

```json
{
  "mcpServers": [
    {
      "name": "ai-database",
      "command": "node",
      "args": ["/path/to/mcp-ai-database/dist/index.js"]
    }
  ]
}
```

## VS Code (with MCP Extension)

Add to `.vscode/mcp.json`:

```json
{
  "servers": {
    "ai-database": {
      "command": "node",
      "args": ["./mcp-ai-database/dist/index.js"]
    }
  }
}
```

## Using with npx

If published to npm, you can use:

```json
{
  "mcpServers": {
    "ai-database": {
      "command": "npx",
      "args": ["-y", "mcp-ai-database"]
    }
  }
}
```
