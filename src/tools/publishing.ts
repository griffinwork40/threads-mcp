import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ThreadsClient } from '../client.js';
import { formatToolResult, formatToolError } from '../utils.js';

async function publishContainer(client: ThreadsClient, uid: string, containerId: string) {
  return client.post<{ id: string }>(`/${uid}/threads_publish`, { creation_id: containerId });
}

export function registerPublishingTools(server: McpServer, client: ThreadsClient): void {

  // ─── create_text_post ────────────────────────────────────────────────────
  server.tool(
    'create_text_post',
    'Create a text-only Threads post. Set publish:true to immediately publish, or false to get a container_id for later publishing.',
    {
      text: z.string().describe('The text content of the post'),
      publish: z.boolean().default(true).describe('Whether to immediately publish (default: true)'),
      reply_control: z.enum(['everyone', 'accounts_you_follow', 'mentioned_only', 'parent_post_author_only', 'followers_only']).optional().describe('Who can reply'),
      reply_to_id: z.string().optional().describe('Thread ID to reply to'),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();
        const container = await client.post<{ id: string }>(`/${uid}/threads`, {
          media_type: 'TEXT',
          text: args.text,
          reply_control: args.reply_control,
          reply_to_id: args.reply_to_id,
        });

        if (!args.publish) {
          return formatToolResult({ container_id: container.id });
        }

        const published = await publishContainer(client, uid, container.id);
        return formatToolResult(published);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── create_image_post ───────────────────────────────────────────────────
  server.tool(
    'create_image_post',
    'Create a Threads post with an image. Set publish:true to immediately publish.',
    {
      image_url: z.string().url().describe('Public URL of the image to post'),
      text: z.string().optional().describe('Optional caption text'),
      publish: z.boolean().default(true).describe('Whether to immediately publish (default: true)'),
      reply_control: z.enum(['everyone', 'accounts_you_follow', 'mentioned_only', 'parent_post_author_only', 'followers_only']).optional(),
      alt_text: z.string().optional().describe('Accessibility alt text for the image'),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();
        const container = await client.post<{ id: string }>(`/${uid}/threads`, {
          media_type: 'IMAGE',
          image_url: args.image_url,
          text: args.text,
          reply_control: args.reply_control,
          alt_text: args.alt_text,
        });

        if (!args.publish) {
          return formatToolResult({ container_id: container.id });
        }

        const published = await publishContainer(client, uid, container.id);
        return formatToolResult(published);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── create_video_post ───────────────────────────────────────────────────
  server.tool(
    'create_video_post',
    'Create a Threads post with a video. Videos require processing time — use get_container_status to check readiness, then publish_thread when FINISHED.',
    {
      video_url: z.string().url().describe('Public URL of the video to post'),
      text: z.string().optional().describe('Optional caption text'),
      publish: z.boolean().default(false).describe('Whether to auto-publish after upload (default: false — videos need processing time)'),
      reply_control: z.enum(['everyone', 'accounts_you_follow', 'mentioned_only', 'parent_post_author_only', 'followers_only']).optional(),
      alt_text: z.string().optional().describe('Accessibility alt text for the video'),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();
        const container = await client.post<{ id: string }>(`/${uid}/threads`, {
          media_type: 'VIDEO',
          video_url: args.video_url,
          text: args.text,
          reply_control: args.reply_control,
          alt_text: args.alt_text,
        });

        if (!args.publish) {
          return formatToolResult({ container_id: container.id });
        }

        // Poll until finished, then publish
        await client.pollUntilFinished(container.id);
        const published = await publishContainer(client, uid, container.id);
        return formatToolResult(published);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── create_carousel_post ────────────────────────────────────────────────
  server.tool(
    'create_carousel_post',
    'Create a carousel post with multiple images or videos. Set publish:true to immediately publish after container creation.',
    {
      items: z.array(z.object({
        type: z.enum(['IMAGE', 'VIDEO']).describe('Media type of this carousel item'),
        url: z.string().url().describe('Public URL of the image or video'),
        alt_text: z.string().optional().describe('Alt text for this item'),
      })).min(2).max(20).describe('Carousel items (2-20 items)'),
      text: z.string().optional().describe('Optional caption text for the carousel'),
      publish: z.boolean().default(true).describe('Whether to immediately publish (default: true)'),
      reply_control: z.enum(['everyone', 'accounts_you_follow', 'mentioned_only', 'parent_post_author_only', 'followers_only']).optional(),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();

        // Step 1: Create individual item containers
        const itemIds: string[] = [];
        for (const item of args.items) {
          const urlField = item.type === 'IMAGE' ? 'image_url' : 'video_url';
          const itemContainer = await client.post<{ id: string }>(`/${uid}/threads`, {
            media_type: item.type,
            [urlField]: item.url,
            is_carousel_item: 'true',
            alt_text: item.alt_text,
          });
          itemIds.push(itemContainer.id);
        }

        // Step 2: Create the carousel container
        const carouselContainer = await client.post<{ id: string }>(`/${uid}/threads`, {
          media_type: 'CAROUSEL',
          children: itemIds.join(','),
          text: args.text,
          reply_control: args.reply_control,
        });

        if (!args.publish) {
          return formatToolResult({
            container_id: carouselContainer.id,
            item_count: itemIds.length,
          });
        }

        const published = await publishContainer(client, uid, carouselContainer.id);
        return formatToolResult(published);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── publish_thread ──────────────────────────────────────────────────────
  server.tool(
    'publish_thread',
    'Publish a previously created media container. Use after create_*_post with publish:false, or after a video finishes processing.',
    {
      container_id: z.string().describe('The container ID returned by a create_* tool'),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();
        const published = await publishContainer(client, uid, args.container_id);
        return formatToolResult(published);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── get_container_status ────────────────────────────────────────────────
  server.tool(
    'get_container_status',
    'Check the processing status of a media container (useful for videos)',
    {
      container_id: z.string().describe('The container ID to check'),
    },
    async (args) => {
      try {
        const data = await client.get(`/${args.container_id}`, {
          fields: 'id,status,error_message',
        });
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── delete_thread ───────────────────────────────────────────────────────
  server.tool(
    'delete_thread',
    'Delete a Threads post by ID',
    {
      thread_id: z.string().describe('The ID of the thread to delete'),
    },
    async (args) => {
      try {
        const data = await client.delete(`/${args.thread_id}`);
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── repost_thread ───────────────────────────────────────────────────────
  server.tool(
    'repost_thread',
    'Repost (share) a Threads post from another user',
    {
      thread_id: z.string().describe('The ID of the thread to repost'),
    },
    async (args) => {
      try {
        const data = await client.post(`/${args.thread_id}/repost`, {});
        return formatToolResult(data);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );

  // ─── quote_thread ────────────────────────────────────────────────────────
  server.tool(
    'quote_thread',
    'Create a quote post that references another thread',
    {
      thread_id: z.string().describe('The ID of the thread to quote'),
      text: z.string().optional().describe('Your commentary text to add to the quote'),
      publish: z.boolean().default(true).describe('Whether to immediately publish (default: true)'),
      reply_control: z.enum(['everyone', 'accounts_you_follow', 'mentioned_only', 'parent_post_author_only', 'followers_only']).optional(),
    },
    async (args) => {
      try {
        const uid = await client.getMyUserId();
        const container = await client.post<{ id: string }>(`/${uid}/threads`, {
          media_type: 'TEXT',
          text: args.text,
          quote_post_id: args.thread_id,
          reply_control: args.reply_control,
        });

        if (!args.publish) {
          return formatToolResult({ container_id: container.id });
        }

        const published = await publishContainer(client, uid, container.id);
        return formatToolResult(published);
      } catch (err) {
        return formatToolError(err);
      }
    },
  );
}
