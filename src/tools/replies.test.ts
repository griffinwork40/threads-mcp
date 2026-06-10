import { describe, it, expect, vi, afterEach } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ThreadsClient } from '../client.js';
import { registerRepliesTools } from './replies.js';

const TEST_TOKEN = 'replies-test-token';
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
  registerRepliesTools(server, client);

  return { fetchMock, client, server };
}

function getToolHandler(server: McpServer, name: string) {
  const tools = (server as unknown as { _registeredTools: Record<string, { handler: (args: Record<string, unknown>) => Promise<unknown> }> })._registeredTools;
  const tool = tools[name];
  if (!tool) throw new Error(`Tool ${name} not registered`);
  return tool.handler;
}

describe('replies tools', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  describe('get_replies', () => {
    it('calls GET /{threadId}/replies with fields', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [{ id: 'reply1', text: 'reply content' }] }),
      });

      const handler = getToolHandler(server, 'get_replies');
      const result = await handler({ thread_id: 'thread_parent' }) as { content: Array<{ text: string }>; isError: boolean };

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('/thread_parent/replies');
      expect(url).toContain('fields=');
      expect(result.isError).toBe(false);
      expect(result.content[0].text).toContain('reply1');
    });

    it('passes pagination params', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'get_replies');
      await handler({ thread_id: 'thr1', limit: 5, after: 'cur_abc' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('limit=5');
      expect(url).toContain('after=cur_abc');
    });
  });

  describe('get_conversation', () => {
    it('calls GET /{threadId}/conversation', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'get_conversation');
      await handler({ thread_id: 'conv_thread' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('/conv_thread/conversation');
    });
  });

  describe('reply_to_thread', () => {
    it('creates reply with reply_to_id then publishes', async () => {
      const { fetchMock, server } = makeClientAndServer();
      // Create reply container
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'reply_container' }),
      });
      // Publish reply
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'reply_published' }),
      });

      const handler = getToolHandler(server, 'reply_to_thread');
      const result = await handler({ thread_id: 'parent_thread', text: 'My reply' }) as { content: Array<{ text: string }>; isError: boolean };

      expect(fetchMock).toHaveBeenCalledTimes(2);

      // First call: create reply container with reply_to_id
      const [, createInit] = fetchMock.mock.calls[0] as [string, RequestInit];
      const createBody = new URLSearchParams(createInit.body as string);
      expect(createBody.get('reply_to_id')).toBe('parent_thread');
      expect(createBody.get('text')).toBe('My reply');

      // Second call: publish
      const [publishUrl, publishInit] = fetchMock.mock.calls[1] as [string, RequestInit];
      expect(publishUrl).toContain('threads_publish');
      const publishBody = new URLSearchParams(publishInit.body as string);
      expect(publishBody.get('creation_id')).toBe('reply_container');

      expect(result.isError).toBe(false);
      expect(result.content[0].text).toContain('reply_published');
    });
  });

  describe('manage_reply', () => {
    it('calls POST /{threadId}/manage_reply with hide param', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true }),
      });

      const handler = getToolHandler(server, 'manage_reply');
      await handler({ thread_id: 'reply_abc', hide: true });

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain('/reply_abc/manage_reply');
      const body = new URLSearchParams(init.body as string);
      expect(body.get('hide')).toBe('true');
    });

    it('sends hide=false to unhide a reply', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true }),
      });

      const handler = getToolHandler(server, 'manage_reply');
      await handler({ thread_id: 'reply_xyz', hide: false });

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = new URLSearchParams(init.body as string);
      expect(body.get('hide')).toBe('false');
    });
  });
});
