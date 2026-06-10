import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ThreadsClient } from '../client.js';
import { formatToolResult, formatToolError } from '../utils.js';

export function registerProfileTools(server: McpServer, client: ThreadsClient): void {

  // ─── get_profile ──────────────────────────────────────────────────────────
  server.tool(
    'get_profile',
    'Get the authenticated user\'s Threads profile information',
    {
      fields: z.string().optional().describe(
        'Comma-separated fields to return. Default: id,username,name,threads_profile_picture_url,threads_biography,followers_count,following_count'
      ),
      user_id: z.string().optional().describe('User ID to fetch (defaults to authenticated user)'),
    },
    async (args) => {
      try {
        const uid = args.user_id ?? await client.getMyUserId();
        const fields = args.fields ??
          'id,username,name,threads_profile_picture_url,threads_biography,followers_count,following_count';
        const data = await client.get(`/${uid}`, { fields });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── get_publishing_limit ─────────────────────────────────────────────────
  server.tool(
    'get_publishing_limit',
    'Get the current publishing quota usage and limits for the authenticated user',
    {
      fields: z.string().optional().describe(
        'Fields to return. Default: quota_usage,config'
      ),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();
        const fields = args.fields ?? 'quota_usage,config';
        const data = await client.get(`/${uid}/threads_publishing_limit`, { fields });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── get_account_insights ────────────────────────────────────────────────
  server.tool(
    'get_account_insights',
    'Get insights/analytics for the authenticated user\'s Threads account',
    {
      metric: z.string().describe(
        'Comma-separated metrics to retrieve (e.g. views,likes,replies,reposts,quotes,followers_count)'
      ),
      period: z.string().describe(
        'Time period for metrics: day, week, days_28, month, lifetime'
      ),
      breakdown: z.string().optional().describe(
        'Breakdown dimension for supported metrics (e.g. country, city, age, gender)'
      ),
      since: z.string().optional().describe('Unix timestamp for start of range'),
      until: z.string().optional().describe('Unix timestamp for end of range'),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();
        const data = await client.get(`/${uid}/threads_insights`, {
          metric: args.metric,
          period: args.period,
          breakdown: args.breakdown,
          since: args.since,
          until: args.until,
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );
}
