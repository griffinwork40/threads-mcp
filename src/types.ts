/**
 * Threads API shared types and enums
 */

// ─── Enums ──────────────────────────────────────────────────────────────────

export enum MediaType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  VIDEO = 'VIDEO',
  CAROUSEL = 'CAROUSEL',
  REPOST_FACADE = 'REPOST_FACADE',
}

export enum ReplyControl {
  EVERYONE = 'everyone',
  ACCOUNTS_YOU_FOLLOW = 'accounts_you_follow',
  MENTIONED_ONLY = 'mentioned_only',
}

export enum HideStatus {
  HIDE = 'hide',
  UNHIDE = 'unhide',
}

export enum ContainerStatusEnum {
  IN_PROGRESS = 'IN_PROGRESS',
  FINISHED = 'FINISHED',
  PUBLISHED = 'PUBLISHED',
  ERROR = 'ERROR',
  EXPIRED = 'EXPIRED',
}

// ─── Core Interfaces ─────────────────────────────────────────────────────────

export interface ThreadsProfile {
  id: string;
  username?: string;
  name?: string;
  threads_profile_picture_url?: string;
  threads_biography?: string;
  followers_count?: number;
  following_count?: number;
  is_verified?: boolean;
}

export interface ThreadsMedia {
  id: string;
  media_type?: MediaType;
  media_url?: string;
  permalink?: string;
  text?: string;
  timestamp?: string;
  username?: string;
  like_count?: number;
  replies_count?: number;
  repost_count?: number;
  quote_count?: number;
  is_quote_post?: boolean;
  has_replies?: boolean;
  root_post?: { id: string };
  replied_to?: { id: string };
  hide_status?: HideStatus;
  reply_audience?: string;
}

export interface InsightValue {
  value: number;
  end_time?: string;
}

export interface ThreadsInsights {
  id: string;
  name: string;
  period: string;
  values?: InsightValue[];
  title?: string;
  description?: string;
}

export interface ContainerStatus {
  id: string;
  status: ContainerStatusEnum;
  error_message?: string;
}

export interface PublishingLimit {
  quota_usage: number;
  config?: {
    quota_total: number;
    quota_duration: number;
  };
}

export interface PaginatedResponse<T> {
  data: T[];
  paging?: {
    cursors?: {
      before?: string;
      after?: string;
    };
    next?: string;
    previous?: string;
  };
}

// ─── Error ───────────────────────────────────────────────────────────────────

export class ThreadsApiError extends Error {
  constructor(
    message: string,
    public readonly code?: number,
    public readonly errorSubcode?: number,
    public readonly fbtraceId?: string,
  ) {
    super(message);
    this.name = 'ThreadsApiError';
  }
}

// ─── API Response shapes ──────────────────────────────────────────────────────

export interface ThreadsErrorBody {
  error: {
    message: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    fbtrace_id?: string;
  };
}

export interface PublishResponse {
  id: string;
}

export interface RepostResponse {
  success: boolean;
  repost_id?: string;
}

export interface DeleteResponse {
  success: boolean;
}

export interface ManageReplyResponse {
  success: boolean;
}
