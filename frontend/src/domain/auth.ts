import type { Database, Person, Role } from './domain.ts';
import { requestMaintenance } from './maintenance-domain.ts';
import { validNotificationChanges } from './notification-domain.ts';
export const sessionKey = 'smart-classroom.auth.v1';
export const demoPassword = 'Demo@123';
export type Session = { personId: string; expiresAt: number };
export const permissions: Record<Role, string[]> = {
  admin: [
    'dashboard',
    'assets',
    'loans',
    'rooms',
    'categories',
    'suppliers',
    'maintenance',
    'reports',
    'people',
    'permissions',
    'assistant',
    'notifications',
  ],
  staff: [
    'dashboard',
    'assets',
    'loans',
    'rooms',
    'categories',
    'suppliers',
    'maintenance',
    'reports',
    'assistant',
    'notifications',
  ],
  lecturer: ['assets', 'loans', 'maintenance', 'assistant', 'notifications'],
};
export function canAccess(role: Role, page: string) {
  return permissions[role].includes(page);
}
export function authenticate(
  db: Database,
  username: string,
  password: string,
): Session {
  const aliases: Record<string, string> = {
    admin: 'ND-01',
    staff: 'ND-02',
    giangvien: 'ND-03',
  };
  const login = username.trim().toLowerCase();
  const user = db.people.find(
    (p) =>
      p.id.toLowerCase() === (aliases[login] || login).toLowerCase() ||
      (!!p.email && p.email.toLowerCase() === login),
  );
  if (!user || !user.enabled || password !== demoPassword)
    throw new Error(
      'Tài khoản hoặc mật khẩu không đúng, hoặc tài khoản đã bị khóa.',
    );
  return { personId: user.id, expiresAt: Date.now() + 8 * 60 * 60 * 1000 };
}
export function sessionPerson(
  db: Database,
  session: Session | null,
  now = Date.now(),
): Person | undefined {
  return session &&
    typeof session.personId === 'string' &&
    Number.isFinite(session.expiresAt) &&
    session.expiresAt > now
    ? db.people.find((p) => p.id === session.personId && p.enabled)
    : undefined;
}
export function readSession(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
  } catch {
    return null;
  }
}
// Kiểm tra thao tác ở tầng lưu demo; backend sau này phải kiểm tra lại từng API.
export function canCommit(
  person: Person | undefined,
  before: Database,
  after: Database,
): boolean {
  if (!person?.enabled) return false;
  if (!validNotificationChanges(before, after, person.id)) return false;
  if (person.role === 'admin') return true;
  if (JSON.stringify(before.people) !== JSON.stringify(after.people))
    return false;
  if (person.role === 'staff') return true;
  for (const key of ['assets', 'rooms', 'categories', 'suppliers'] as const)
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key]))
      return false;
  const previous = before.maintenance || [],
    next = after.maintenance || [];
  if (
    previous.some(
      (m) =>
        !next.some(
          (n) => n.id === m.id && JSON.stringify(n) === JSON.stringify(m),
        ),
    )
  )
    return false;
  if (new Set(next.map((m) => m.id)).size !== next.length) return false;
  if (
    next.some(
      (m) =>
        !previous.some((n) => n.id === m.id) &&
        (m.requesterId !== person.id ||
          m.status !== 'Chờ tiếp nhận' ||
          m.assigneeId !== '' ||
          m.supplierId !== '' ||
          Object.keys(m).some(
            (k) =>
              ![
                'id',
                'requesterId',
                'assetId',
                'title',
                'type',
                'plannedDate',
                'notes',
                'status',
                'assigneeId',
                'supplierId',
                'createdAt',
                'history',
              ].includes(k),
          )),
    )
  )
    return false;
  const added = next.filter((m) => !previous.some((n) => n.id === m.id));
  if (added.length > 1) return false;
  try {
    for (const m of added) requestMaintenance(before, m, person.id);
  } catch {
    return false;
  }
  const newNotifications = (after.notifications || []).filter(
    (n) => !before.notifications?.some((old) => old.id === n.id),
  );
  if (
    newNotifications.some((n) => {
      if (
        !after.people.some(
          (p) => p.id === n.recipientId && p.enabled && p.role !== 'lecturer',
        )
      )
        return true;
      if (n.category === 'maintenance')
        return !added.some((m) => n.href === 'maintenance?view=' + m.id);
      return !after.loans.some(
        (l) =>
          l.borrowerId === person.id &&
          n.href === 'loans/' + l.id &&
          (!before.loans.some((old) => old.id === l.id) ||
            (l.status === 'Đã hủy' &&
              before.loans.some(
                (old) => old.id === l.id && old.status !== 'Đã hủy',
              ))),
      );
    })
  )
    return false;
  if (before.loans.some((l) => !after.loans.some((n) => n.id === l.id)))
    return false;
  return after.loans.every((l) => {
    const old = before.loans.find((n) => n.id === l.id);
    if (!old) return l.borrowerId === person.id && l.status === 'Chờ duyệt';
    if (JSON.stringify(old) === JSON.stringify(l)) return true;
    return (
      old.borrowerId === person.id &&
      ['Chờ duyệt', 'Đã duyệt'].includes(old.status) &&
      l.status === 'Đã hủy' &&
      JSON.stringify({ ...l, status: old.status }) === JSON.stringify(old)
    );
  });
}
