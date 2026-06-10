import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ThreadsClient } from '../client.js';
import { formatToolResult, formatToolError } from '../utils.js';

const DEFAULT_REPLY_FIELDS = 'id,text,media_type,permalink,timestamp,username,hide_status,replied_to';

export function registerRepliesTools(server: McpServer, client: ThreadsClient): void {

  // ─── get_replies ─────────────────────────────────────────────────────────
  server.tool(
    'get_replies',
    'Get direct replies to a specific Threads post',
    {
      thread_id: z.string().describe('The ID of the thread to get replies for'),
      fields: z.string().optional().describe(`Fields to return. Default: ${DEFAULT_REPLY_FIELDS}`),
      limit: z.number().int().min(1).max(100).optional().describe('Number of replies per page'),
      after: z.string().optional().describe('Cursor for next page'),
      before: z.string().optional().describe('Cursor for previous page'),
    },
    async (args) => {
      try {
        const data = await client.get(`/${args.thread_id}/replies`, {
          fields: args.fields ?? DEFAULT_REPLY_FIELDS,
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

  // ─── get_conversation ────────────────────────────────────────────────────
  server.tool(
    'get_conversation',
    'Get the full conversation thread (all replies at any level) for a Threads post',
    {
      thread_id: z.string().describe('The root thread ID'),
      fields: z.string().optional().describe(`Fields to return. Default: ${DEFAULT_REPLY_FIELDS}`),
      limit: z.number().int().min(1).max(100).optional().describe('Number of results per page'),
      after: z.string().optional().describe('Cursor for next page'),
    },
    async (args) => {
      try {
        const data = await client.get(`/${args.thread_id}/conversation`, {
          fields: args.fields ?? DEFAULT_REPLY_FIELDS,
          limit: args.limit,
          after: args.after,
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── reply_to_thread ─────────────────────────────────────────────────────
  server.tool(
    'reply_to_thread',
    'Post a reply to a Threads post. Creates and immediately publishes a text reply.',
    {
      thread_id: z.string().describe('The ID of the thread to reply to'),
      text: z.string().describe('The text content of the reply'),
      reply_control: z.enum(['everyone', 'accounts_you_follow', 'mentioned_only']).optional(),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();

        // Create the reply container
        const container = await client.post<{ id: string }>(`/${uid}/threads`, {
          media_type: 'TEXT',
          text: args.text,
          reply_to_id: args.thread_id,
          reply_control: args.reply_control,
        });

        // Publish the reply
        const published = await client.post<{ id: string }>(`/${uid}/threads_publish`, {
          creation_id: container.id,
        });

        return formatToolResult(published);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── manage_reply ────────────────────────────────────────────────────────
  server.tool(
    'manage_reply',
    'Hide or unhide a reply on the authenticated user\'s threads',
    {
      thread_id: z.string().describe('The ID of the reply to manage'),
      hide: z.boolean().describe('true to hide the reply, false to unhide it'),
    },
    async (args) => {
      try {
        const data = await client.post(`/${args.thread_id}/manage_reply`, {
          hide: String(args.hide),
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );
}
