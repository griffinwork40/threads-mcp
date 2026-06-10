import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ThreadsClient } from './client.js';
import { ThreadsApiError, ContainerStatusEnum } from './types.js';
import { buildQueryParams } from './utils.js';

const TEST_TOKEN = 'test-secret-token-abc123';
const BASE_URL = 'https://graph.threads.net/v1.0';

function makeClient(overrides?: { userId?: string }) {
  return new ThreadsClient({
    baseUrl: BASE_URL,
    token: TEST_TOKEN,
    userId: overrides?.userId,
  });
}

describe('buildQueryParams', () => {
  it('strips undefined and null values', () => {
    const result = buildQueryParams({ a: 'hello', b: undefined, c: null, d: 42 });
    expect(result).toEqual({ a: 'hello', d: '42' });
  });

  it('joins arrays as comma-separated strings', () => {
    const result = buildQueryParams({ fields: ['id', 'text', 'timestamp'] });
    expect(result).toEqual({ fields: 'id,text,timestamp' });
  });

  it('handles empty arrays by omitting the key', () => {
    const result = buildQueryParams({ fields: [] });
    expect(result).toEqual({});
  });

  it('converts booleans to strings', () => {
    const result = buildQueryParams({ flag: true });
    expect(result).toEqual({ flag: 'true' });
  });
});

describe('ThreadsClient', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  // ─── Token injection ──────────────────────────────────────────────────────

  it('injects access_token as query param in GET requests', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [] }),
    });

    const client = makeClient({ userId: 'user123' });
    await client.get('/user123/threads');

    expect(fetchMock).toHaveBeenCalledOnce();
    const calledUrl = fetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain(`access_token=${TEST_TOKEN}`);
  });

  it('injects access_token in POST requests via body', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: 'container123' }),
    });

    const client = makeClient({ userId: 'user123' });
    await client.post('/user123/threads', { text: 'hello' });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = new URLSearchParams(init.body as string);
    expect(body.get('access_token')).toBe(TEST_TOKEN);
  });

  it('injects access_token in DELETE requests as query param', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true }),
    });

    const client = makeClient({ userId: 'user123' });
    await client.delete('/thread123');

    expect(fetchMock).toHaveBeenCalledOnce();
    const calledUrl = fetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain(`access_token=${TEST_TOKEN}`);
  });

  // ─── Token redaction ──────────────────────────────────────────────────────

  it('redacts token from error messages containing the request URL', async () => {
    const errorBody = {
      error: {
        message: `Invalid token: https://graph.threads.net/?access_token=${TEST_TOKEN}&foo=bar`,
        code: 190,
      },
    };
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => errorBody,
    });

    const client = makeClient({ userId: 'user123' });
    await expect(client.get('/user123/threads')).rejects.toThrow(ThreadsApiError);

    try {
      await client.get('/user123/threads');
    } catch (err) {
      if (err instanceof ThreadsApiError) {
        expect(err.message).not.toContain(TEST_TOKEN);
        expect(err.message).toContain('[REDACTED]');
      }
    }
  });

  // ─── Error normalization ──────────────────────────────────────────────────

  it('normalizes Threads error shape { error: { message, code } } to ThreadsApiError', async () => {
    const errorBody = {
      error: {
        message: 'Invalid OAuth access token.',
        code: 190,
        error_subcode: 463,
        fbtrace_id: 'trace123',
      },
    };
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => errorBody,
    });

    const client = makeClient({ userId: 'user123' });
    let caught: unknown;
    try {
      await client.get('/user123/threads');
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ThreadsApiError);
    if (caught instanceof ThreadsApiError) {
      expect(caught.code).toBe(190);
      expect(caught.errorSubcode).toBe(463);
      expect(caught.fbtraceId).toBe('trace123');
    }
  });

  it('handles non-JSON error responses gracefully', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => { throw new Error('not json'); },
    });

    const client = makeClient({ userId: 'user123' });
    await expect(client.get('/user123/threads')).rejects.toThrow(ThreadsApiError);
  });

  // ─── getMyUserId caching ──────────────────────────────────────────────────

  it('caches getMyUserId() — only calls /me once for multiple calls', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'user456' }),
    });

    const client = makeClient(); // no userId provided
    const id1 = await client.getMyUserId();
    const id2 = await client.getMyUserId();
    const id3 = await client.getMyUserId();

    expect(id1).toBe('user456');
    expect(id2).toBe('user456');
    expect(id3).toBe('user456');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('returns provided userId without API call', async () => {
    const client = makeClient({ userId: 'pre-known-user' });
    const id = await client.getMyUserId();

    expect(id).toBe('pre-known-user');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // ─── pollUntilFinished ────────────────────────────────────────────────────

  it('pollUntilFinished() resolves when status=FINISHED', async () => {
    vi.useFakeTimers();

    const responses = [
      { id: 'cid1', status: ContainerStatusEnum.IN_PROGRESS },
      { id: 'cid1', status: ContainerStatusEnum.IN_PROGRESS },
      { id: 'cid1', status: ContainerStatusEnum.FINISHED },
    ];
    let callCount = 0;
    fetchMock.mockImplementation(async () => ({
      ok: true,
      json: async () => responses[Math.min(callCount++, responses.length - 1)],
    }));

    const client = makeClient({ userId: 'user123' });
    const pollPromise = client.pollUntilFinished('cid1', 6, 100);

    // Advance timers repeatedly until the promise settles
    await vi.runAllTimersAsync();

    const result = await pollPromise;
    expect(result.id).toBe('cid1');
    expect(result.status).toBe(ContainerStatusEnum.FINISHED);

    vi.useRealTimers();
  });

  it('pollUntilFinished() rejects with error_message on ERROR status', async () => {
    vi.useFakeTimers();

    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'cid2',
        status: ContainerStatusEnum.ERROR,
        error_message: 'FAILED_PROCESSING_VIDEO',
      }),
    });

    const client = makeClient({ userId: 'user123' });
    // Attach catch BEFORE advancing timers to avoid unhandled rejection warning
    let caught: unknown;
    const pollPromise = client.pollUntilFinished('cid2', 6, 100).catch((err) => {
      caught = err;
    });

    await vi.runAllTimersAsync();
    await pollPromise;

    expect(caught).toBeInstanceOf(ThreadsApiError);
    expect((caught as ThreadsApiError).message).toBe('FAILED_PROCESSING_VIDEO');

    vi.useRealTimers();
  });

  it('pollUntilFinished() rejects after max attempts', async () => {
    vi.useFakeTimers();

    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'cid3',
        status: ContainerStatusEnum.IN_PROGRESS,
      }),
    });

    const client = makeClient({ userId: 'user123' });
    // Attach catch BEFORE advancing timers to avoid unhandled rejection warning
    let caught: unknown;
    const pollPromise = client.pollUntilFinished('cid3', 3, 100).catch((err) => {
      caught = err;
    });

    await vi.runAllTimersAsync();
    await pollPromise;

    expect(caught).toBeInstanceOf(ThreadsApiError);
    expect((caught as ThreadsApiError).message).toMatch(/max attempts|timed out/i);

    vi.useRealTimers();
  });
});
