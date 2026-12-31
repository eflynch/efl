import type { CalendarResponse } from '../shared/calendar';
import type { Housemate, RemoveHousemateResult } from '../shared/housemates';
import type { ImageInfo, UploadedImage } from '../shared/images';
import type { HouseLink } from '../shared/links';
import type { Usernames } from '../shared/usernames';
import type {
  DeletedPage,
  Page,
  PageSummary,
  Revision,
  RevisionSummary,
  SavePageRequest,
} from '../shared/wiki';

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
  }
}

/** Thrown by savePage when someone else saved the page first. */
export class ConflictError extends ApiError {
  constructor(public current: Page | null) {
    super(409, 'Someone else edited this page while you were editing');
  }
}

export const isSessionExpired = (e: unknown) => e instanceof ApiError && e.status === 401;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    // When the Access session has expired, Access answers with a redirect to
    // its login page. Don't follow it (it's cross-origin); treat it as 401.
    res = await fetch(path, { ...init, redirect: 'manual', credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, "Couldn't reach the server. Check your connection.");
  }
  if (res.type === 'opaqueredirect' || res.status === 401 || res.status === 403) {
    throw new ApiError(401, 'Your session has expired.');
  }
  const body = await res.json().catch(() => null);
  if (res.status === 409) throw new ConflictError((body as { current: Page | null })?.current);
  if (!res.ok) {
    const message = (body as { error?: string } | null)?.error ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, message, body);
  }
  return body as T;
}

const page = (slug: string) => `/api/pages/${encodeURIComponent(slug)}`;

export const api = {
  me: () => request<{ email: string; isAdmin: boolean; links: HouseLink[] }>('/api/me'),
  listHousemates: () => request<Housemate[]>('/api/housemates'),
  addHousemate: (email: string) =>
    request<Housemate[]>('/api/housemates', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    }),
  removeHousemate: (email: string) =>
    request<RemoveHousemateResult>(`/api/housemates/${encodeURIComponent(email)}`, { method: 'DELETE' }),
  listPages: () => request<PageSummary[]>('/api/pages'),
  /** Resolves to null if the page doesn't exist yet. */
  getPage: async (slug: string): Promise<Page | null> => {
    try {
      return await request<Page>(page(slug));
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  savePage: (slug: string, req: SavePageRequest) =>
    request<Page>(page(slug), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(req),
    }),
  listUsernames: () => request<Usernames>('/api/usernames'),
  setUsername: (username: string) =>
    request<Usernames>('/api/usernames', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username }),
    }),
  getCalendar: (from: Date, to: Date) =>
    request<CalendarResponse>(`/api/calendar?from=${from.toISOString()}&to=${to.toISOString()}`),
  listImages: () => request<ImageInfo[]>('/api/images'),
  deleteImage: (key: string) =>
    request<{ ok: true }>(`/api/images/${encodeURIComponent(key)}`, { method: 'DELETE' }),
  uploadImage: (file: File) =>
    request<UploadedImage>('/api/images', {
      method: 'POST',
      headers: { 'content-type': file.type },
      body: file,
    }),
  /** The page's history is kept, so it can be restored. */
  deletePage: (slug: string) => request<{ ok: true }>(page(slug), { method: 'DELETE' }),
  listDeletedPages: () => request<DeletedPage[]>('/api/deleted-pages'),
  listRevisions: (slug: string) => request<RevisionSummary[]>(`${page(slug)}/revisions`),
  getRevision: (slug: string, id: number) => request<Revision>(`${page(slug)}/revisions/${id}`),
};
