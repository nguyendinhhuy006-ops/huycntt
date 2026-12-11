import type { Workspace } from '../types/workspace';
import { request, setCsrfToken } from './httpClient';

export const authApi = {
  async login(username: string, password: string): Promise<Workspace> {
    const workspace = await request<Workspace>('/login', {
      method: 'POST',
      body: { username, password },
    });
    setCsrfToken(workspace.csrfToken);
    return workspace;
  },

  async changePassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    await request('/password', {
      method: 'PUT',
      body: { currentPassword, newPassword },
    });
    setCsrfToken('');
  },

  async logout(): Promise<void> {
    await request('/logout', { method: 'DELETE' });
    setCsrfToken('');
  },
};
