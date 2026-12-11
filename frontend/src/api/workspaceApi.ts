import type { Database } from '../domain/domain';
import type { Workspace } from '../types/workspace';
import { request, setCsrfToken } from './httpClient';
import { deriveCommand } from './workspaceCommand';

export const online = import.meta.env.VITE_DATA_MODE !== 'demo';

export const emptyDatabase: Database = {
  assets: [],
  loans: [],
  rooms: [],
  categories: [],
  suppliers: [],
  people: [],
  audit: [],
  maintenance: [],
  notifications: [],
};

async function load(): Promise<Workspace> {
  const workspace = await request<Workspace>('', { method: 'GET' });
  setCsrfToken(workspace.csrfToken);
  return workspace;
}

export const workspaceApi = {
  load,

  async commit(
    before: Database,
    after: Database,
    revision: string,
  ): Promise<Workspace> {
    const command = deriveCommand(before, after);
    if (!command) return load();

    // Giữ khóa duy nhất cho lệnh gửi đi để backend nhận diện yêu cầu trùng.
    const workspace = await request<Workspace>('/commands', {
      method: 'POST',
      body: { revision, command },
      idempotencyKey: crypto.randomUUID(),
    });
    setCsrfToken(workspace.csrfToken);
    return workspace;
  },
};
