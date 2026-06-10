import { ThreadsApiError } from './types.js';

/**
 * Builds URLSearchParams from an object, stripping undefined/null values.
 * Arrays are joined as comma-separated strings.
 */
export function buildQueryParams(
  args: Record<string, string | number | boolean | string[] | undefined | null>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(args)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      if (value.length > 0) {
        result[key] = value.join(',');
      }
    } else {
      result[key] = String(value);
    }
  }
  return result;
}

/**
 * Redacts the access_token value from a string (URL or error message).
 * Replaces the token value with [REDACTED].
 */
export function redactToken(str: string): string {
  return str.replace(/(access_token=)[^&\s"']+/g, '$1[REDACTED]');
}

/**
 * Formats a successful tool result as MCP content.
 * Redacts any access_token values that may appear in echoed URLs within the data.
 */
export function formatToolResult(data: unknown): {
  content: Array<{ type: 'text'; text: string }>;
  isError: false;
} {
  const raw = JSON.stringify(data, null, 2);
  return {
    content: [
      {
        type: 'text',
        text: redactToken(raw),
      },
    ],
    isError: false,
  };
}

/**
 * Formats an error as MCP content with isError:true.
 * Never re-throws; always returns a safe error response.
 */
export function formatToolError(err: unknown): {
  content: Array<{ type: 'text'; text: string }>;
  isError: true;
} {
  let message: string;
  if (err instanceof ThreadsApiError) {
    const parts: string[] = [`Threads API Error: ${err.message}`];
    if (err.code !== undefined) parts.push(`Code: ${err.code}`);
    if (err.errorSubcode !== undefined) parts.push(`Subcode: ${err.errorSubcode}`);
    message = parts.join('\n');
  } else if (err instanceof Error) {
    message = err.message;
  } else {
    message = String(err);
  }

  // Ensure no token leaks in error output
  message = redactToken(message);

  return {
    content: [
      {
        type: 'text',
        text: message,
      },
    ],
    isError: true,
  };
}
