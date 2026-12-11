import type { Session } from '../domain/auth';
import type { Database } from '../domain/domain';

export interface Workspace {
  database: Database;
  session: Session;
  revision: string;
  csrfToken: string;
  mustChangePassword: boolean;
  source: string;
}
