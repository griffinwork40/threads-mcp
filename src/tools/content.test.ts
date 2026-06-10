import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ThreadsClient } from '../client.js';
import { registerContentTools } from './content.js';

const TEST_TOKEN = 'content-test-token';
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
  registerContentTools(server, client);

  return { fetchMock, client, server };
}

function getToolHandler(server: McpServer, name: string) {
  const tools = (server as unknown as { _registeredTools: Record<string, { handler: (args: Record<string, unknown>) => Promise<unknown> }> })._registeredTools;
  const tool = tools[name];
  if (!tool) throw new Error(`Tool ${name} not registered`);
  return tool.handler;
}

describe('content tools', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  describe('list_my_threads', () => {
    it('calls GET /{userId}/threads with default fields', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [{ id: 'thread1', text: 'Hello' }] }),
      });

      const handler = getToolHandler(server, 'list_my_threads');
      const result = await handler({}) as { content: Array<{ text: string }>; isError: boolean };

      expect(fetchMock).toHaveBeenCalledOnce();
      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain(`/${TEST_USER_ID}/threads`);
      expect(result.isError).toBe(false);
      expect(result.content[0].text).toContain('thread1');
    });

    it('passes pagination cursors when provided', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'list_my_threads');
      await handler({ limit: 10, after: 'cursor123' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('limit=10');
      expect(url).toContain('after=cursor123');
    });

    it('passes before cursor when provided', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'list_my_threads');
      await handler({ before: 'prevCursor' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('before=prevCursor');
    });
  });

  describe('list_my_replies', () => {
    it('calls GET /{userId}/replies', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'list_my_replies');
      await handler({});

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain(`/${TEST_USER_ID}/replies`);
    });
  });

  describe('get_thread', () => {
    it('calls GET /{threadId} with fields', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'thread123', text: 'test post', media_type: 'TEXT' }),
      });

      const handler = getToolHandler(server, 'get_thread');
      const result = await handler({ thread_id: 'thread123' }) as { content: Array<{ text: string }> };

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('/thread123');
      expect(url).toContain('fields=');
      expect(result.content[0].text).toContain('thread123');
    });

    it('passes custom fields through unchanged', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'thread123' }),
      });

      const handler = getToolHandler(server, 'get_thread');
      await handler({ thread_id: 'thread123', fields: 'id,text,like_count' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('like_count');
    });
  });

  describe('get_thread_insights', () => {
    it('calls GET /{threadId}/insights with metric param', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [{ name: 'views', values: [{ value: 50 }] }] }),
      });

      const handler = getToolHandler(server, 'get_thread_insights');
      await handler({ thread_id: 'thread123', metric: 'views,likes,replies' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('/thread123/insights');
      expect(url).toContain('metric=');
      expect(url).toContain('views');
    });
  });

  describe('get_mentions', () => {
    it('calls GET /{userId}/threads with user_id param for mentions', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'get_mentions');
      await handler({});

      const url = fetchMock.mock.calls[0][0] as string;
      // mentions uses the threads endpoint filtered by mention type
      expect(url).toContain(TEST_USER_ID);
    });
  });
});
