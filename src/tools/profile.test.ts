import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ThreadsClient } from '../client.js';
import { registerProfileTools } from './profile.js';

const TEST_TOKEN = 'profile-test-token';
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
  registerProfileTools(server, client);

  return { fetchMock, client, server };
}

function getToolHandler(server: McpServer, name: string) {
  // _registeredTools is a plain object keyed by tool name, with a `handler` function
  const tools = (server as unknown as { _registeredTools: Record<string, { handler: (args: Record<string, unknown>) => Promise<unknown> }> })._registeredTools;
  const tool = tools[name];
  if (!tool) throw new Error(`Tool ${name} not registered`);
  return tool.handler;
}

describe('profile tools', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  describe('get_profile', () => {
    it('calls GET /{userId} with default fields', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: TEST_USER_ID, username: 'testuser' }),
      });

      const handler = getToolHandler(server, 'get_profile');
      const result = await handler({}) as { content: Array<{ text: string }> };

      expect(fetchMock).toHaveBeenCalledOnce();
      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain(`/${TEST_USER_ID}`);
      expect(url).toContain('fields=');
      expect(result.content[0].text).toContain('testuser');
    });

    it('passes custom fields when provided', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: TEST_USER_ID }),
      });

      const handler = getToolHandler(server, 'get_profile');
      await handler({ fields: 'id,username,followers_count' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('followers_count');
    });

    it('returns isError:true on API error', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ error: { message: 'Bad request', code: 100 } }),
      });

      const handler = getToolHandler(server, 'get_profile');
      const result = await handler({}) as { isError: boolean; content: Array<{ text: string }> };

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain('Threads API Error');
    });
  });

  describe('get_publishing_limit', () => {
    it('calls GET /{userId}/threads_publishing_limit', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [{ quota_usage: 5, config: { quota_total: 250, quota_duration: 86400 } }] }),
      });

      const handler = getToolHandler(server, 'get_publishing_limit');
      const result = await handler({}) as { content: Array<{ text: string }> };

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('threads_publishing_limit');
      expect(result.content[0].text).toContain('quota_usage');
    });

    it('includes fields param in request', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'get_publishing_limit');
      await handler({});

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('fields=');
    });
  });

  describe('get_account_insights', () => {
    it('calls GET /{userId}/threads_insights with metric param', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [{ id: 'id1', name: 'views', period: 'day', values: [{ value: 100 }] }],
        }),
      });

      const handler = getToolHandler(server, 'get_account_insights');
      await handler({ metric: 'views,likes', period: 'day' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('threads_insights');
      expect(url).toContain('metric=');
      expect(url).toContain('views');
      expect(url).toContain('period=day');
    });

    it('passes breakdown param when provided', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'get_account_insights');
      await handler({ metric: 'views', period: 'lifetime', breakdown: 'country' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('breakdown=country');
    });
  });
});
