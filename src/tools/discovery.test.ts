import { describe, it, expect, vi, afterEach } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ThreadsClient } from '../client.js';
import { registerDiscoveryTools } from './discovery.js';

const TEST_TOKEN = 'discovery-test-token';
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
  registerDiscoveryTools(server, client);

  return { fetchMock, client, server };
}

function getToolHandler(server: McpServer, name: string) {
  const tools = (server as unknown as { _registeredTools: Record<string, { handler: (args: Record<string, unknown>) => Promise<unknown> }> })._registeredTools;
  const tool = tools[name];
  if (!tool) throw new Error(`Tool ${name} not registered`);
  return tool.handler;
}

describe('discovery tools', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  describe('search_keyword', () => {
    it('calls GET /threads/search with q param', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'search_keyword');
      await handler({ q: 'TypeScript' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('/threads/search');
      expect(url).toContain('q=TypeScript');
    });

    it('passes search_type and search_mode params', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'search_keyword');
      await handler({ q: 'hello', search_type: 'KEYWORD', search_mode: 'RECENT' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('search_type=KEYWORD');
      expect(url).toContain('search_mode=RECENT');
    });

    it('passes limit when provided', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'search_keyword');
      await handler({ q: 'test', limit: 20 });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('limit=20');
    });
  });

  describe('lookup_profile', () => {
    it('calls GET /users with username param', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [{ id: 'other_user', username: 'janedoe' }] }),
      });

      const handler = getToolHandler(server, 'lookup_profile');
      const result = await handler({ username: 'janedoe' }) as { content: Array<{ text: string }> };

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('username=janedoe');
      expect(result.content[0].text).toContain('janedoe');
    });
  });

  describe('list_profile_posts', () => {
    it('calls GET /{userId}/threads for another user', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [{ id: 'post1' }] }),
      });

      const handler = getToolHandler(server, 'list_profile_posts');
      await handler({ user_id: 'other_user_123' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('/other_user_123/threads');
    });

    it('passes pagination params', async () => {
      const { fetchMock, server } = makeClientAndServer();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      const handler = getToolHandler(server, 'list_profile_posts');
      await handler({ user_id: 'uid2', limit: 15, after: 'page_cursor' });

      const url = fetchMock.mock.calls[0][0] as string;
      expect(url).toContain('limit=15');
      expect(url).toContain('after=page_cursor');
    });
  });
});
