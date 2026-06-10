import {
  ThreadsApiError,
  ContainerStatus,
  ContainerStatusEnum,
  ThreadsErrorBody,
} from './types.js';
import { buildQueryParams, redactToken } from './utils.js';

export interface ThreadsClientConfig {
  baseUrl: string;
  token: string;
  userId?: string;
}

export class ThreadsClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private cachedUserId: string | null;

  constructor(config: ThreadsClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.token = config.token;
    this.cachedUserId = config.userId ?? null;
  }

  // ─── Public API ───────────────────────────────────────────────────────────

  async getMyUserId(): Promise<string> {
    if (this.cachedUserId) return this.cachedUserId;

    const data = await this.get<{ id: string }>('/me', { fields: 'id' });
    this.cachedUserId = data.id;
    return data.id;
  }

  async get<T>(path: string, params?: Record<string, string | number | boolean | string[] | undefined | null>): Promise<T> {
    const queryParams = buildQueryParams({
      ...(params ?? {}),
      access_token: this.token,
    });
    const url = this.buildUrl(path, queryParams);
    const response = await fetch(url);
    return this.handleResponse<T>(response);
  }

  async post<T>(path: string, body?: Record<string, string | number | boolean | undefined | null>): Promise<T> {
    const formData = new URLSearchParams();
    formData.append('access_token', this.token);

    if (body) {
      for (const [key, value] of Object.entries(body)) {
        if (value !== undefined && value !== null) {
          formData.append(key, String(value));
        }
      }
    }

    const url = `${this.baseUrl}${path}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
    });
    return this.handleResponse<T>(response);
  }

  async delete<T>(path: string): Promise<T> {
    const queryParams = buildQueryParams({ access_token: this.token });
    const url = this.buildUrl(path, queryParams);
    const response = await fetch(url, { method: 'DELETE' });
    return this.handleResponse<T>(response);
  }

  async pollUntilFinished(
    containerId: string,
    maxAttempts = 6,
    intervalMs = 10_000,
  ): Promise<ContainerStatus> {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const status = await this.get<ContainerStatus>(`/${containerId}`, {
        fields: 'id,status,error_message',
      });

      if (status.status === ContainerStatusEnum.FINISHED || status.status === ContainerStatusEnum.PUBLISHED) {
        return status;
      }

      if (status.status === ContainerStatusEnum.ERROR) {
        throw new ThreadsApiError(
          status.error_message ?? 'Container processing failed',
        );
      }

      if (attempt < maxAttempts - 1) {
        await this.sleep(intervalMs);
      }
    }

    throw new ThreadsApiError(
      `Container ${containerId} timed out after ${maxAttempts} max attempts`,
    );
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  private buildUrl(path: string, params: Record<string, string>): string {
    const qs = new URLSearchParams(params).toString();
    return `${this.baseUrl}${path}${qs ? '?' + qs : ''}`;
  }

  private async handleResponse<T>(response: Response): Promise<T> {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      if (!response.ok) {
        throw new ThreadsApiError(`HTTP ${response.status}`);
      }
      throw new ThreadsApiError(`Failed to parse response as JSON`);
    }

    if (!response.ok) {
      this.handleError(body);
    }

    return body as T;
  }

  private handleError(body: unknown): never {
    if (
      body !== null &&
      typeof body === 'object' &&
      'error' in body &&
      body.error !== null &&
      typeof body.error === 'object'
    ) {
      const errBody = body as ThreadsErrorBody;
      const { message, code, error_subcode, fbtrace_id } = errBody.error;
      const safeMessage = redactToken(message);
      throw new ThreadsApiError(safeMessage, code, error_subcode, fbtrace_id);
    }

    throw new ThreadsApiError(`Unknown API error: ${redactToken(String(body))}`);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
