/**
 * Critical security test: verifies that the THREADS_ACCESS_TOKEN
 * never appears in any tool response or error message.
 *
 * Strategy: mock fetch to always return a response whose JSON body
 * echoes the called URL (which contains the token). Then assert the
 * literal token value is absent from all content[].text outputs.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ThreadsClient } from './client.js';
import { registerProfileTools } from './tools/profile.js';
import { registerContentTools } from './tools/content.js';
import { registerPublishingTools } from './tools/publishing.js';
import { registerRepliesTools } from './tools/replies.js';
import { registerDiscoveryTools } from './tools/discovery.js';

const REAL_TOKEN = 'SUPER_SECRET_TOKEN_XYZ_12345';
const BASE_URL = 'https://graph.threads.net/v1.0';
const TEST_USER_ID = 'user_redaction_test';

function getToolHandler(server: McpServer, name: string) {
  const tools = (server as unknown as {
    _registeredTools: Record<string, { handler: (args: Record<string, unknown>) => Promise<{ content: Array<{ text: string }> }> }>;
  })._registeredTools;
  const tool = tools[name];
  if (!tool) throw new Error(`Tool ${name} not registered`);
  return tool.handler;
}

function assertNoTokenLeak(result: { content: Array<{ text: string }> }) {
  for (const item of result.content) {
    expect(item.text, `Token leaked in content: ${item.text.slice(0, 200)}`).not.toContain(REAL_TOKEN);
  }
}

describe('token redaction — all tools', () => {
  let server: McpServer;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const client = new ThreadsClient({
      baseUrl: BASE_URL,
      token: REAL_TOKEN,
      userId: TEST_USER_ID,
    });

    server = new McpServer({ name: 'test-redaction', version: '1.0' });
    registerProfileTools(server, client);
    registerContentTools(server, client);
    registerPublishingTools(server, client);
    registerRepliesTools(server, client);
    registerDiscoveryTools(server, client);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  // Helper: mock fetch to echo the URL in a response (token leak scenario)
  function mockEchoUrl() {
    fetchMock.mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => ({
        id: 'test_id',
        data: [],
        // Deliberately echo the URL that contains the token
        _debug_url_echo: url,
        url_with_token: `${url}&extra=data`,
      }),
    }));
  }

  // Helper: mock fetch to return an error whose body references the token URL
  function mockErrorWithToken() {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        error: {
          message: `Invalid access token: ${BASE_URL}/?access_token=${REAL_TOKEN}&foo=bar`,
          code: 190,
        },
      }),
    });
  }

  // ─── Profile tools ────────────────────────────────────────────────────────

  it('get_profile: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'get_profile')({});
    assertNoTokenLeak(result);
  });

  it('get_profile: no token in error response', async () => {
    mockErrorWithToken();
    const result = await getToolHandler(server, 'get_profile')({});
    assertNoTokenLeak(result);
  });

  it('get_publishing_limit: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'get_publishing_limit')({});
    assertNoTokenLeak(result);
  });

  it('get_account_insights: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'get_account_insights')({
      metric: 'views',
      period: 'day',
    });
    assertNoTokenLeak(result);
  });

  // ─── Content tools ────────────────────────────────────────────────────────

  it('list_my_threads: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'list_my_threads')({});
    assertNoTokenLeak(result);
  });

  it('list_my_replies: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'list_my_replies')({});
    assertNoTokenLeak(result);
  });

  it('get_thread: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'get_thread')({ thread_id: 'thr1' });
    assertNoTokenLeak(result);
  });

  it('get_thread_insights: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'get_thread_insights')({
      thread_id: 'thr1',
      metric: 'views',
    });
    assertNoTokenLeak(result);
  });

  it('get_mentions: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'get_mentions')({});
    assertNoTokenLeak(result);
  });

  // ─── Publishing tools ─────────────────────────────────────────────────────

  it('create_text_post: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'create_text_post')({
      text: 'Hello',
      publish: false,
    });
    assertNoTokenLeak(result);
  });

  it('create_image_post: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'create_image_post')({
      image_url: 'https://example.com/img.jpg',
      publish: false,
    });
    assertNoTokenLeak(result);
  });

  it('create_video_post: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'create_video_post')({
      video_url: 'https://example.com/vid.mp4',
      publish: false,
    });
    assertNoTokenLeak(result);
  });

  it('create_carousel_post: no token in success response', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'item1', _debug_url_echo: `url_with_token=${REAL_TOKEN}` }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'item2', _debug_url_echo: `url_with_token=${REAL_TOKEN}` }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'carousel1', _debug_url_echo: `url_with_token=${REAL_TOKEN}` }) });

    const result = await getToolHandler(server, 'create_carousel_post')({
      items: [
        { type: 'IMAGE', url: 'https://example.com/1.jpg' },
        { type: 'IMAGE', url: 'https://example.com/2.jpg' },
      ],
      publish: false,
    });
    assertNoTokenLeak(result);
  });

  it('publish_thread: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'publish_thread')({ container_id: 'cid' });
    assertNoTokenLeak(result);
  });

  it('get_container_status: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'get_container_status')({ container_id: 'cid' });
    assertNoTokenLeak(result);
  });

  it('delete_thread: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'delete_thread')({ thread_id: 'thr1' });
    assertNoTokenLeak(result);
  });

  it('repost_thread: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'repost_thread')({ thread_id: 'thr1' });
    assertNoTokenLeak(result);
  });

  it('quote_thread: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'quote_thread')({
      thread_id: 'thr1',
      text: 'my thoughts',
      publish: false,
    });
    assertNoTokenLeak(result);
  });

  // ─── Replies tools ────────────────────────────────────────────────────────

  it('get_replies: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'get_replies')({ thread_id: 'thr1' });
    assertNoTokenLeak(result);
  });

  it('get_conversation: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'get_conversation')({ thread_id: 'thr1' });
    assertNoTokenLeak(result);
  });

  it('reply_to_thread: no token in success response', async () => {
    // Two calls: create + publish
    // Mock responses echo the access_token in URLs (realistic scenario)
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 'reply_cid',
          _debug_url_echo: `${BASE_URL}/user_redaction_test/threads?access_token=${REAL_TOKEN}`,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 'reply_pub',
          _debug_url_echo: `${BASE_URL}/user_redaction_test/threads_publish?access_token=${REAL_TOKEN}`,
        }),
      });

    const result = await getToolHandler(server, 'reply_to_thread')({
      thread_id: 'parent',
      text: 'my reply',
    });
    assertNoTokenLeak(result);
  });

  it('manage_reply: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'manage_reply')({
      thread_id: 'reply1',
      hide: true,
    });
    assertNoTokenLeak(result);
  });

  // ─── Discovery tools ──────────────────────────────────────────────────────

  it('search_keyword: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'search_keyword')({ q: 'test' });
    assertNoTokenLeak(result);
  });

  it('lookup_profile: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'lookup_profile')({ username: 'testuser' });
    assertNoTokenLeak(result);
  });

  it('list_profile_posts: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'list_profile_posts')({ user_id: 'other_user' });
    assertNoTokenLeak(result);
  });

  it('search_locations: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'search_locations')({ q: 'New York' });
    assertNoTokenLeak(result);
  });

  it('get_location: no token in success response', async () => {
    mockEchoUrl();
    const result = await getToolHandler(server, 'get_location')({ location_id: 'loc123' });
    assertNoTokenLeak(result);
  });
});
