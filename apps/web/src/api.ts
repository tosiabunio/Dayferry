import { msg } from './i18n.ts';
import {
  CHANGED_AT_HEADER,
  CLIENT_HEADER,
  type AgentOverview,
  type AgentScope,
  type CreateListRequest,
  type CreateRuleRequest,
  type CreateTabRequest,
  type CreateTodoRequest,
  type ImportPreview,
  type DaysResponse,
  type List,
  type ListsResponse,
  type MoveListRequest,
  type MoveTabRequest,
  type MoveTodoRequest,
  type MoveTodoResponse,
  type RenameRequest,
  type Rule,
  type SearchResponse,
  type SessionInfo,
  type Settings,
  type SettingsPatch,
  type DayLabel,
  type Tab,
  type Todo,
  type TrashedTodo,
  type UpdateRuleRequest,
  type UpdateTodoRequest,
} from '@dayferry/domain';
import { newId } from './uuid.ts';

/**
 * This tab's own id, sent with every request, so that the events its changes cause can be told
 * apart from another device's.
 */
export const CLIENT_ID = newId();

/** An answer from the API that was not a success; status 0 when the server was not reached. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }

  /**
   * Transient failures keep the original request in the outbox for retry.
   */
  get unreachable(): boolean {
    return this.status === 0 || this.status >= 500 || this.status === 408 || this.status === 429;
  }
}

export async function request<T>(
  method: string,
  url: string,
  body?: unknown,
  changedAt?: string,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: {
        [CLIENT_HEADER]: CLIENT_ID,
        ...(changedAt === undefined ? {} : { [CHANGED_AT_HEADER]: changedAt }),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? null : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, msg('Dayferry could not be reached'));
  }
  if (!res.ok) {
    const message = await res
      .json()
      .then((b: { message?: string }) => b.message)
      .catch(() => undefined);
    throw new ApiError(res.status, message ?? res.statusText);
  }
  try {
    return (res.status === 204 ? undefined : await res.json()) as T;
  } catch {
    throw new ApiError(0, msg('Incomplete response'));
  }
}

/**
 * A change to send to the server, as plain data: it can be kept on the device while offline and
 * sent later, in the order the changes were made.
 */
export interface Change {
  method: 'POST' | 'PATCH' | 'DELETE';
  url: string;
  body?: unknown;
}

/** What the server answers to a change: the rows as stored, which replace what is shown. */
export type ChangeAnswer =
  Todo | MoveTodoResponse | Tab | List | Tab[] | List[] | Rule | Settings | undefined;

/** Sends a change, with when it was made, so that a change sent late cannot undo a later one. */
export const sendChange = (change: Change, changedAt: string): Promise<ChangeAnswer> =>
  request<ChangeAnswer>(change.method, change.url, change.body, changedAt);

const change = (method: Change['method'], url: string, body?: unknown): Change =>
  body === undefined ? { method, url } : { method, url, body };

/** The changes the board makes, to give to `sendChange`. */
export const changes = {
  createTodo: (body: CreateTodoRequest) => change('POST', '/api/todos', body),
  updateTodo: (id: string, body: UpdateTodoRequest & { expectedNotes?: string }) =>
    change('PATCH', `/api/todos/${id}`, body),
  moveTodo: (id: string, body: MoveTodoRequest) => change('POST', `/api/todos/${id}/move`, body),
  deleteTodo: (id: string) => change('DELETE', `/api/todos/${id}`),
  restoreTodo: (id: string) => change('POST', `/api/todos/${id}/restore`),

  createTab: (body: CreateTabRequest) => change('POST', '/api/tabs', body),
  renameTab: (id: string, body: RenameRequest) => change('PATCH', `/api/tabs/${id}`, body),
  moveTab: (id: string, body: MoveTabRequest) => change('POST', `/api/tabs/${id}/move`, body),
  deleteTab: (id: string) => change('DELETE', `/api/tabs/${id}`),
  createList: (body: CreateListRequest) => change('POST', '/api/lists', body),
  renameList: (id: string, body: RenameRequest) => change('PATCH', `/api/lists/${id}`, body),
  moveList: (id: string, body: MoveListRequest) => change('POST', `/api/lists/${id}/move`, body),
  deleteList: (id: string) => change('DELETE', `/api/lists/${id}`),

  createRule: (body: CreateRuleRequest) => change('POST', '/api/rules', body),
  updateRule: (id: string, body: UpdateRuleRequest) => change('PATCH', `/api/rules/${id}`, body),
  deleteRule: (id: string) => change('DELETE', `/api/rules/${id}`),

  changeLabel: (id: string, value: DayLabel | null) =>
    change('PATCH', '/api/settings', { labelChange: { id, value } }),
  updateSettings: (patch: SettingsPatch) => change('PATCH', '/api/settings', patch),
};

export const api = {
  agents: () => request<AgentOverview>('GET', '/api/agents'),
  createAgent: (name: string, scope: AgentScope, days: number) =>
    request<{ token: string; id: string; expiresAt: string }>('POST', '/api/agents', {
      name,
      scope,
      days,
    }),
  revokeAgent: (id: string) => request<void>('DELETE', '/api/agents/' + id),
  previewImport: (file: unknown, preferences: boolean) =>
    request<ImportPreview>('POST', '/api/import/preview', { file, preferences }),
  applyImport: (file: unknown, preferences: boolean, confirmation: string) =>
    request<ImportPreview>('POST', '/api/import', { file, preferences, confirmation }),
  session: () => request<SessionInfo>('GET', '/api/session'),
  signOut: () => request<void>('POST', '/api/auth/sign-out'),
  devSignIn: () => request<void>('POST', '/api/auth/dev/sign-in'),

  days: (from: string, to: string) =>
    request<DaysResponse>('GET', `/api/days?${new URLSearchParams({ from, to })}`),
  trash: () => request<TrashedTodo[]>('GET', '/api/trash'),
  lists: () => request<ListsResponse>('GET', '/api/lists'),
  rules: () => request<Rule[]>('GET', '/api/rules'),
  search: (q: string) =>
    request<SearchResponse>('GET', `/api/search?${new URLSearchParams({ q })}`),
  settings: () => request<Settings>('GET', '/api/settings'),
};
