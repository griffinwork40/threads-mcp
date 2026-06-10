import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ThreadsClient } from '../client.js';
import { formatToolResult, formatToolError } from '../utils.js';

const DEFAULT_PROFILE_FIELDS = 'id,username,name,threads_profile_picture_url,threads_biography,followers_count';
const DEFAULT_THREAD_FIELDS = 'id,text,media_type,permalink,timestamp,username,like_count,replies_count';

export function registerDiscoveryTools(server: McpServer, client: ThreadsClient): void {

  // ─── search_keyword ──────────────────────────────────────────────────────
  server.tool(
    'search_keyword',
    'Search Threads posts by keyword. Requires threads_keyword_search permission.',
    {
      q: z.string().describe('The search query / keyword'),
      search_type: z.string().optional().describe('Search type (e.g. KEYWORD, TAG)'),
      search_mode: z.string().optional().describe('Search mode (e.g. RECENT, TOP)'),
      fields: z.string().optional().describe(`Fields to return. Default: ${DEFAULT_THREAD_FIELDS}`),
      limit: z.number().int().min(1).max(100).optional().describe('Number of results'),
      after: z.string().optional().describe('Cursor for next page'),
    },
    async (args) => {
      try {
        const data = await client.get('/threads/search', {
          q: args.q,
          search_type: args.search_type,
          search_mode: args.search_mode,
          fields: args.fields ?? DEFAULT_THREAD_FIELDS,
          limit: args.limit,
          after: args.after,
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── lookup_profile ──────────────────────────────────────────────────────
  server.tool(
    'lookup_profile',
    'Look up a Threads user profile by username. Requires threads_profile_discovery permission.',
    {
      username: z.string().describe('The Threads username to look up (without @)'),
      fields: z.string().optional().describe(`Profile fields to return. Default: ${DEFAULT_PROFILE_FIELDS}`),
    },
    async (args) => {
      try {
        const data = await client.get('/users', {
          username: args.username,
          fields: args.fields ?? DEFAULT_PROFILE_FIELDS,
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── list_profile_posts ──────────────────────────────────────────────────
  server.tool(
    'list_profile_posts',
    'List public Threads posts from a specific user by their user ID',
    {
      user_id: z.string().describe('The user ID whose posts to list'),
      fields: z.string().optional().describe(`Fields to return. Default: ${DEFAULT_THREAD_FIELDS}`),
      limit: z.number().int().min(1).max(100).optional().describe('Number of results per page'),
      after: z.string().optional().describe('Cursor for next page'),
      before: z.string().optional().describe('Cursor for previous page'),
    },
    async (args) => {
      try {
        const data = await client.get(`/${args.user_id}/threads`, {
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

  // ─── search_locations ────────────────────────────────────────────────────
  server.tool(
    'search_locations',
    'Search for location tags that can be attached to Threads posts',
    {
      q: z.string().describe('Location name to search for'),
      limit: z.number().int().min(1).max(50).optional().describe('Number of results'),
    },
    async (args) => {
      try {
        const data = await client.get('/locations/search', {
          q: args.q,
          limit: args.limit,
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── get_location ────────────────────────────────────────────────────────
  server.tool(
    'get_location',
    'Get details about a specific location tag by its ID',
    {
      location_id: z.string().describe('The location ID to look up'),
      fields: z.string().optional().describe('Fields to return (e.g. id,name,location)'),
    },
    async (args) => {
      try {
        const data = await client.get(`/${args.location_id}`, {
          fields: args.fields ?? 'id,name,location',
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );
}
