import { describe, it, expect, vi, afterEach } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ThreadsClient } from '../client.js';
import { registerPublishingTools } from './publishing.js';
import { ContainerStatusEnum } from '../types.js';

const TEST_TOKEN = 'publishing-test-token';
const BASE_URL = 'https://graph.threads.net/v1.0';
const TEST_USER_ID = 'user789';

function makeClientAndServer() {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);

  const client = new ThreadsClient({
    baseUrl: BASE_URL,
    token: TEST_TOKEN,
    userId: TEST_USER_ID,
  });

  const server = new McpServer({ name: 'test', version: '1.0' });
  registerPublishingTools(server, client);

  return { fetchMock, client, server };
}

function getToolHandler(server: McpServer, name: string) {
  const tools = (server as unknown as { _registeredTools: Record<string, { handler: (args: Record<string, unknown>) => Promise<unknown> }> })._registeredTools;
  const tool = tools[name];
  if (!tool) throw new Error(`Tool ${name} not registered`);
  return tool.handler;
}

describe('publishing tools', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  describe('create_text_post', () => {
    it('with publish:false, only creates container and returns container_id', async () => {
      const { fetchMock, server } = makeClientAndServer();
      // POST to create container
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'container_abc' }),
      });

      const handler = getToolHandler(server, 'create_text_post');
      const result = await handler({ text: 'Hello world', publish: false }) as { content: Array<{ text: string }>; isError: boolean };

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain(`/${TEST_USER_ID}/threads`);
      expect(init.method).toBe('POST');
      const body = new URLSearchParams(init.body as string);
      expect(body.get('media_type')).toBe('TEXT');
      expect(body.get('text')).toBe('Hello world');
      expect(result.isError).toBe(false);
      expect(result.content[0].text).toContain('container_abc');
    });

    it('with publish:true does create then publish_thread in sequence', async () => {
      const { fetchMock, server } = makeClientAndServer();
      // POST to create container
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'container_xyz' }),
      });
      // POST to publish
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'thread_pub1' }),
      });

      const handler = getToolHandler(server, 'create_text_post');
      const result = await handler({ text: 'Hello world', publish: true }) as { content: Array<{ text: string }>; isError: boolean };

      expect(fetchMock).toHaveBeenCalledTimes(2);
      // First call: create container
      const [createUrl] = fetchMock.mock.calls[0] as [string];
      expect(createUrl).toContain(`/${TEST_USER_ID}/threads`);
      // Second call: publish
      const [publishUrl, publishInit] = fetchMock.mock.calls[1] as [string, RequestInit];
      expect(publishUrl).toContain(`/${TEST_USER_ID}/threads_publish`);
      const publishBody = new URLSearchParams(publishInit.body as string);
      expect(publishBody.get('creation_id')).toBe('container_xyz');
      expect(result.isError).toBe(false);
      expect(result.content[0].text).toContain('thread_pub1');
    });

    it('passes reply_control when set', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'c1' }),
      });

      const handler = getToolHandler(server, 'create_text_post');
      await handler({ text: 'test', publish: false, reply_control: 'everyone' });

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = new URLSearchParams(init.body as string);
      expect(body.get('reply_control')).toBe('everyone');
    });
  });

  describe('create_image_post', () => {
    it('creates image container with IMAGE media_type and image_url', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'img_container' }),
      });

      const handler = getToolHandler(server, 'create_image_post');
      const result = await handler({ image_url: 'https://example.com/img.jpg', publish: false }) as { content: Array<{ text: string }> };

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = new URLSearchParams(init.body as string);
      expect(body.get('media_type')).toBe('IMAGE');
      expect(body.get('image_url')).toBe('https://example.com/img.jpg');
      expect(result.content[0].text).toContain('img_container');
    });
  });

  describe('create_video_post', () => {
    it('creates video container and returns container_id without auto-publish', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'vid_container' }),
      });

      const handler = getToolHandler(server, 'create_video_post');
      const result = await handler({ video_url: 'https://example.com/vid.mp4', publish: false }) as { content: Array<{ text: string }> };

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = new URLSearchParams(init.body as string);
      expect(body.get('media_type')).toBe('VIDEO');
      expect(body.get('video_url')).toBe('https://example.com/vid.mp4');
      expect(result.content[0].text).toContain('vid_container');
      // Only 1 call — no auto-publish
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('create_carousel_post', () => {
    it('creates N item containers then 1 CAROUSEL container', async () => {
      const { fetchMock, server } = makeClientAndServer();
      // 3 item containers
      fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'item1' }) });
      fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'item2' }) });
      fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'item3' }) });
      // CAROUSEL container
      fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'carousel_cid' }) });

      const handler = getToolHandler(server, 'create_carousel_post');
      const result = await handler({
        items: [
          { type: 'IMAGE', url: 'https://example.com/1.jpg' },
          { type: 'IMAGE', url: 'https://example.com/2.jpg' },
          { type: 'IMAGE', url: 'https://example.com/3.jpg' },
        ],
        publish: false,
      }) as { content: Array<{ text: string }> };

      // 3 item posts + 1 carousel container = 4 calls
      expect(fetchMock).toHaveBeenCalledTimes(4);

      // Each item call should have is_carousel_item=true
      for (let i = 0; i < 3; i++) {
        const [, init] = fetchMock.mock.calls[i] as [string, RequestInit];
        const body = new URLSearchParams(init.body as string);
        expect(body.get('is_carousel_item')).toBe('true');
      }

      // Carousel container call
      const [, carouselInit] = fetchMock.mock.calls[3] as [string, RequestInit];
      const carouselBody = new URLSearchParams(carouselInit.body as string);
      expect(carouselBody.get('media_type')).toBe('CAROUSEL');
      expect(carouselBody.get('children')).toContain('item1');
      expect(carouselBody.get('children')).toContain('item2');
      expect(carouselBody.get('children')).toContain('item3');

      expect(result.content[0].text).toContain('carousel_cid');
    });
  });

  describe('publish_thread', () => {
    it('calls POST /{uid}/threads_publish with creation_id', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'published_thread' }),
      });

      const handler = getToolHandler(server, 'publish_thread');
      const result = await handler({ container_id: 'cid_abc' }) as { content: Array<{ text: string }> };

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain(`/${TEST_USER_ID}/threads_publish`);
      const body = new URLSearchParams(init.body as string);
      expect(body.get('creation_id')).toBe('cid_abc');
      expect(result.content[0].text).toContain('published_thread');
    });
  });

  describe('get_container_status', () => {
    it('calls GET /{containerId} with status fields', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'cid1', status: ContainerStatusEnum.FINISHED }),
      });

      const handler = getToolHandler(server, 'get_container_status');
      const result = await handler({ container_id: 'cid1' }) as { content: Array<{ text: string }> };

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('/cid1');
      expect(url).toContain('status');
      expect(result.content[0].text).toContain('FINISHED');
    });
  });

  describe('delete_thread', () => {
    it('calls DELETE /{threadId}', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true }),
      });

      const handler = getToolHandler(server, 'delete_thread');
      await handler({ thread_id: 'thread_del' });

      expect(fetchMock).toHaveBeenCalledOnce();
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/thread_del');
      expect((init as RequestInit).method).toBe('DELETE');
    });
  });

  describe('repost_thread', () => {
    it('calls POST /{id}/repost', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'repost_id', success: true }),
      });

      const handler = getToolHandler(server, 'repost_thread');
      await handler({ thread_id: 'orig_thread' });

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/orig_thread/repost');
      expect(init.method).toBe('POST');
    });
  });

  describe('quote_thread', () => {
    it('creates a quote post with quote_post_id', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'quote_container' }),
      });

      const handler = getToolHandler(server, 'quote_thread');
      await handler({ thread_id: 'thread_to_quote', text: 'My thoughts', publish: false });

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = new URLSearchParams(init.body as string);
      expect(body.get('quote_post_id')).toBe('thread_to_quote');
      expect(body.get('text')).toBe('My thoughts');
    });
  });
});
