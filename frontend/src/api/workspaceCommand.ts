import type { Database, Maintenance } from '../domain/domain';

// Chuyển thay đổi giao diện thành lệnh nghiệp vụ để backend kiểm tra quyền và revision.
const changed = (a: unknown, b: unknown) =>
  JSON.stringify(a) !== JSON.stringify(b);
function oneChange<T extends { id: string }>(before: T[], after: T[]) {
  if (before.some((a) => !after.some((b) => a.id === b.id)))
    throw new Error('Không hỗ trợ xóa hồ sơ. Hãy ngừng sử dụng.');
  const rows = after.filter((a) =>
    changed(
      before.find((b) => b.id === a.id),
      a,
    ),
  );
  if (rows.length > 1) throw new Error('Chỉ lưu một hồ sơ mỗi lần.');
  return rows[0];
}
function assignment(m: Maintenance) {
  return {
    assigneeId: m.assigneeId,
    supplierId: m.supplierId,
    plannedDate: m.plannedDate,
    mode: m.mode,
    expectedReturnDate: m.expectedReturnDate,
  };
}
export function deriveCommand(before: Database, after: Database): unknown {
  const loan = oneChange(before.loans, after.loans);
  if (loan) {
    const old = before.loans.find((l) => l.id === loan.id);
    if (!old)
      return {
        type: 'loan.create',
        data: {
          id: loan.id,
          borrowerId: loan.borrowerId,
          purpose: loan.purpose,
          date: new Date(loan.date).toISOString(),
          due: new Date(loan.due).toISOString(),
          assetIds: loan.items.map((i) => i.assetId),
        },
      };
    let action =
      loan.status === 'Đã duyệt'
        ? 'approve'
        : loan.status === 'Từ chối'
          ? 'reject'
          : loan.status === 'Đã hủy'
            ? 'cancel'
            : loan.status === 'Đang mượn'
              ? 'handover'
              : 'return';
    const returned = loan.items
      .filter(
        (i) =>
          i.returnedAt &&
          !old.items.find((j) => j.assetId === i.assetId)?.returnedAt,
      )
      .map((i) => ({ assetId: i.assetId, condition: i.condition }));
    if (returned.length) action = 'return';
    return {
      type: 'loan.action',
      id: loan.id,
      data: { action, ...(returned.length ? { items: returned } : {}) },
    };
  }
  const maintenance = oneChange(
    before.maintenance || [],
    after.maintenance || [],
  );
  if (maintenance) {
    const old = before.maintenance?.find((m) => m.id === maintenance.id);
    if (!old) {
      const input = {
        assetId: maintenance.assetId,
        title: maintenance.title,
        type: maintenance.type,
        plannedDate: maintenance.plannedDate,
        notes: maintenance.notes,
        ...(maintenance.status === 'Chờ tiếp nhận'
          ? {}
          : assignment(maintenance)),
      };
      return {
        type:
          maintenance.status === 'Chờ tiếp nhận'
            ? 'maintenance.request'
            : 'maintenance.create',
        data: { id: maintenance.id, input },
      };
    }
    let action: string,
      values: Record<string, unknown> = {};
    if (old.status === 'Chờ tiếp nhận') {
      action = 'accept';
      values = assignment(maintenance);
    } else if (old.assigneeId !== maintenance.assigneeId) {
      action = 'reassign';
      values = {
        assigneeId: maintenance.assigneeId,
        supplierId: maintenance.supplierId,
      };
    } else if (
      old.mode !== maintenance.mode &&
      maintenance.mode === 'external'
    ) {
      action = 'escalate';
      values = {
        supplierId: maintenance.supplierId,
        reason: maintenance.escalationReason,
        expectedReturnDate: maintenance.expectedReturnDate,
      };
    } else if (maintenance.status === 'Đã hủy') action = 'cancel';
    else if (maintenance.status === 'Hoàn tất') {
      action = 'complete';
      values = {
        cost: maintenance.cost,
        result: maintenance.result,
        outcome: maintenance.outcome,
      };
    } else if (!old.acceptedAt && maintenance.acceptedAt) action = 'receive';
    else if (
      old.status === 'Đã lên lịch' &&
      maintenance.status === 'Đang xử lý'
    )
      action = 'start';
    else throw new Error('Không xác định được thao tác bảo trì.');
    return {
      type: 'maintenance.action',
      id: maintenance.id,
      data: { action, values },
    };
  }
  for (const kind of ['people', 'rooms', 'categories', 'suppliers'] as const) {
    const row = oneChange<{ id: string }>(before[kind], after[kind]);
    if (!row) continue;
    return kind === 'people'
      ? { type: 'person.save', data: row }
      : kind === 'rooms'
        ? { type: 'room.save', data: row }
        : { type: 'catalog.save', data: { kind, entry: row } };
  }
  const asset = oneChange(before.assets, after.assets);
  if (asset) return { type: 'asset.save', data: asset };
  const read = (after.notifications || [])
    .filter(
      (n) =>
        n.readAt && !before.notifications?.find((o) => o.id === n.id)?.readAt,
    )
    .map((n) => n.id);
  if (read.length) return { type: 'notifications.read', data: { ids: read } };
  return undefined;
}
