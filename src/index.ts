import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ThreadsClient } from './client.js';
import { registerProfileTools } from './tools/profile.js';
import { registerContentTools } from './tools/content.js';
import { registerPublishingTools } from './tools/publishing.js';
import { registerRepliesTools } from './tools/replies.js';
import { registerDiscoveryTools } from './tools/discovery.js';

// ─── Fail-fast: token must be present ───────────────────────────────────────

const token = process.env.THREADS_ACCESS_TOKEN;
if (!token) {
  console.error('Error: THREADS_ACCESS_TOKEN environment variable is required.');
  console.error('Set it to your Threads API access token before starting the server.');
  process.exit(1);
}

// ─── Build the client ────────────────────────────────────────────────────────

const client = new ThreadsClient({
  baseUrl: 'https://graph.threads.net/v1.0',
  token,
  userId: process.env.THREADS_USER_ID,
});

// ─── Create and configure the MCP server ────────────────────────────────────

const server = new McpServer({
  name: 'threads-mcp',
  version: '1.0.0',
});

registerProfileTools(server, client);
registerContentTools(server, client);
registerPublishingTools(server, client);
registerRepliesTools(server, client);
registerDiscoveryTools(server, client);

// ─── Connect via stdio ───────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
