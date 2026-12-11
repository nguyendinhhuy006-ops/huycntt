import type { AppNotification, Database } from './domain.ts';

export function notify(
  db: Database,
  recipients: string[],
  actorId: string,
  title: string,
  message: string,
  category: AppNotification['category'],
  href: string,
) {
  const ids = [...new Set(recipients)].filter(
    (id) => id !== actorId && db.people.some((p) => p.id === id && p.enabled),
  );
  const now = new Date().toISOString();
  db.notifications = [
    ...ids.map((recipientId) => ({
      id: crypto.randomUUID(),
      recipientId,
      title,
      message,
      category,
      href,
      createdAt: now,
    })),
    ...(db.notifications || []),
  ];
}
export function markNotificationsRead(
  db: Database,
  actorId: string,
  ids?: string[],
): Database {
  if (!db.people.some((p) => p.id === actorId && p.enabled))
    throw new Error('Tài khoản không còn hoạt động.');
  if (
    ids?.some(
      (id) =>
        !db.notifications?.some(
          (n) => n.id === id && n.recipientId === actorId,
        ),
    )
  )
    throw new Error('Bạn không có quyền cập nhật thông báo này.');
  const next = structuredClone(db),
    now = new Date().toISOString();
  next.notifications = next.notifications?.map((n) =>
    n.recipientId === actorId && !n.readAt && (!ids || ids.includes(n.id))
      ? { ...n, readAt: now }
      : n,
  );
  return next;
}
export function validNotificationChanges(
  before: Database,
  after: Database,
  actorId: string,
) {
  const next = after.notifications || [];
  return (before.notifications || []).every((old) => {
    const n = next.find((n) => n.id === old.id);
    if (!n) return false;
    if (JSON.stringify(old) === JSON.stringify(n)) return true;
    return (
      old.recipientId === actorId &&
      !old.readAt &&
      !!n.readAt &&
      Number.isFinite(Date.parse(n.readAt)) &&
      JSON.stringify({ ...n, readAt: undefined }) ===
        JSON.stringify({ ...old, readAt: undefined })
    );
  });
}
