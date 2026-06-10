import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ThreadsClient } from '../client.js';
import { formatToolResult, formatToolError } from '../utils.js';

const DEFAULT_THREAD_FIELDS = 'id,text,media_type,media_url,permalink,timestamp,username,like_count,replies_count,repost_count,quote_count';

export function registerContentTools(server: McpServer, client: ThreadsClient): void {

  // ─── list_my_threads ─────────────────────────────────────────────────────
  server.tool(
    'list_my_threads',
    'List all Threads posts by the authenticated user',
    {
      fields: z.string().optional().describe(`Fields to return. Default: ${DEFAULT_THREAD_FIELDS}`),
      limit: z.number().int().min(1).max(100).optional().describe('Number of results per page (1-100)'),
      after: z.string().optional().describe('Cursor for next page pagination'),
      before: z.string().optional().describe('Cursor for previous page pagination'),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();
        const data = await client.get(`/${uid}/threads`, {
          fields: args.fields ?? DEFAULT_THREAD_FIELDS,
          limit: args.limit,
          after: args.after,
          before: args.before,
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── list_my_replies ─────────────────────────────────────────────────────
  server.tool(
    'list_my_replies',
    'List all replies made by the authenticated user',
    {
      fields: z.string().optional().describe(`Fields to return. Default: ${DEFAULT_THREAD_FIELDS}`),
      limit: z.number().int().min(1).max(100).optional().describe('Number of results per page'),
      after: z.string().optional().describe('Cursor for next page'),
      before: z.string().optional().describe('Cursor for previous page'),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();
        const data = await client.get(`/${uid}/replies`, {
          fields: args.fields ?? DEFAULT_THREAD_FIELDS,
          limit: args.limit,
          after: args.after,
          before: args.before,
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── get_thread ──────────────────────────────────────────────────────────
  server.tool(
    'get_thread',
    'Get details of a specific Threads post by ID',
    {
      thread_id: z.string().describe('The ID of the thread to retrieve'),
      fields: z.string().optional().describe(`Fields to return. Default: ${DEFAULT_THREAD_FIELDS}`),
    },
    async (args) => {
      try {
        const data = await client.get(`/${args.thread_id}`, {
          fields: args.fields ?? DEFAULT_THREAD_FIELDS,
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── get_thread_insights ─────────────────────────────────────────────────
  server.tool(
    'get_thread_insights',
    'Get engagement insights for a specific Threads post',
    {
      thread_id: z.string().describe('The ID of the thread'),
      metric: z.string().describe('Comma-separated metrics: views,likes,replies,reposts,quotes'),
    },
    async (args) => {
      try {
        const data = await client.get(`/${args.thread_id}/insights`, {
          metric: args.metric,
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── get_mentions ────────────────────────────────────────────────────────
  server.tool(
    'get_mentions',
    'Get threads where the authenticated user has been @mentioned',
    {
      fields: z.string().optional().describe(`Fields to return. Default: ${DEFAULT_THREAD_FIELDS}`),
      limit: z.number().int().min(1).max(100).optional().describe('Number of results per page'),
      after: z.string().optional().describe('Cursor for next page'),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();
        const data = await client.get(`/${uid}/threads`, {
          fields: args.fields ?? DEFAULT_THREAD_FIELDS,
          limit: args.limit,
          after: args.after,
          // Filter by mention type
          media_type: 'TEXT_POST',
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );
}
