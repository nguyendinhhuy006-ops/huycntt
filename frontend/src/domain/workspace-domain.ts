import type { Database, Loan, Person, Room } from './domain.ts';
import { normalizeText } from './catalog-domain.ts';
export function saveRoom(
  db: Database,
  input: Room,
  originalId?: string,
): Database {
  const room = {
    ...input,
    id: input.id.trim(),
    name: input.name.trim(),
    detail: input.detail.trim(),
  };
  if (!/^[A-Za-z0-9._-]{1,40}$/.test(room.id) || !room.name)
    throw new Error('Điền mã phòng hợp lệ và tên phòng.');
  if (originalId && originalId !== room.id)
    throw new Error('Mã phòng đã tạo không thể thay đổi.');
  if (
    db.rooms.some(
      (r) =>
        r.id !== originalId &&
        (normalizeText(r.id) === normalizeText(room.id) ||
          normalizeText(r.name) === normalizeText(room.name)),
    )
  )
    throw new Error('Mã hoặc tên phòng đã tồn tại.');
  if (
    room.capacity !== undefined &&
    (!Number.isInteger(room.capacity) ||
      room.capacity < 1 ||
      room.capacity > 2000)
  )
    throw new Error('Sức chứa phải là số nguyên từ 1 đến 2000 chỗ.');
  if (
    room.roomStatus &&
    !['Đang sử dụng', 'Bảo trì', 'Ngừng sử dụng'].includes(room.roomStatus)
  )
    throw new Error('Trạng thái phòng không hợp lệ.');
  const next = structuredClone(db);
  const i = next.rooms.findIndex((r) => r.id === originalId);
  if (i < 0) next.rooms.push(room);
  else next.rooms[i] = room;
  next.audit.unshift({
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    message: `${originalId ? 'Cập nhật' : 'Thêm'} phòng ${room.id} · ${room.name}`,
  });
  return next;
}
export function savePerson(
  db: Database,
  input: Person,
  actorId: string,
  originalId?: string,
): Database {
  const person = {
    ...input,
    id: input.id.trim(),
    name: input.name.trim(),
    detail: input.detail.trim(),
    email: input.email?.trim(),
    phone: input.phone?.trim(),
  };
  if (
    !/^[A-Za-z0-9._-]{1,40}$/.test(person.id) ||
    !person.name ||
    !person.detail
  )
    throw new Error('Điền mã, họ tên và đơn vị công tác.');
  if (originalId && originalId !== person.id)
    throw new Error('Không thể đổi mã hồ sơ.');
  if (
    db.people.some(
      (p) =>
        p.id !== originalId && normalizeText(p.id) === normalizeText(person.id),
    )
  )
    throw new Error('Mã hồ sơ đã tồn tại.');
  if (person.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email))
    throw new Error('Email không hợp lệ.');
  if (
    person.email &&
    db.people.some(
      (p) =>
        p.id !== originalId &&
        p.email &&
        normalizeText(p.email) === normalizeText(person.email!),
    )
  )
    throw new Error('Email đã được sử dụng.');
  if (
    person.phone &&
    (!/^[+\d\s().-]+$/.test(person.phone) ||
      person.phone.replace(/\D/g, '').length < 8)
  )
    throw new Error('Số điện thoại không hợp lệ.');
  if (!['admin', 'staff', 'lecturer'].includes(person.role))
    throw new Error('Vai trò không hợp lệ.');
  const old = db.people.find((p) => p.id === originalId);
  if (old?.id === actorId && (!person.enabled || person.role !== old.role))
    throw new Error(
      'Không thể khóa hoặc đổi vai trò của tài khoản đang sử dụng.',
    );
  if (
    old?.role === 'admin' &&
    old.enabled &&
    (!person.enabled || person.role !== 'admin') &&
    !db.people.some((p) => p.id !== old.id && p.role === 'admin' && p.enabled)
  )
    throw new Error('Cần giữ ít nhất một quản trị viên đang hoạt động.');
  const next = structuredClone(db);
  const i = next.people.findIndex((p) => p.id === originalId);
  if (i < 0) next.people.push(person);
  else next.people[i] = person;
  // Đổi tên hồ sơ không sửa tên người mượn đã ghi trên phiếu lịch sử.
  next.audit.unshift({
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    message: `${originalId ? 'Cập nhật' : 'Thêm'} hồ sơ ${person.id} · ${person.name}`,
  });
  return next;
}
export type ReportBasis = 'planned' | 'handover' | 'returned';
export function localDay(value: string) {
  const d = new Date(value);
  return Number.isFinite(d.getTime())
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    : '';
}
export function reportDate(loan: Loan, basis: ReportBasis) {
  return basis === 'planned'
    ? loan.date
    : basis === 'handover'
      ? loan.handedAt
      : loan.status === 'Hoàn tất'
        ? loan.items
            .map((i) => i.returnedAt || '')
            .sort()
            .at(-1)
        : undefined;
}
export function filterReportLoans(
  db: Database,
  filters: {
    from: string;
    to: string;
    basis: ReportBasis;
    room: string;
    category: string;
  },
) {
  if (filters.from && filters.to && filters.from > filters.to)
    throw new Error('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
  return db.loans.filter((l) => {
    const date = reportDate(l, filters.basis);
    if (!date) return false;
    const day = localDay(date);
    return (
      (!filters.from || day >= filters.from) &&
      (!filters.to || day <= filters.to) &&
      l.items.some((i) => {
        const a = db.assets.find((a) => a.id === i.assetId);
        return (
          !!a &&
          (!filters.room || a.room === filters.room) &&
          (!filters.category || a.category === filters.category)
        );
      })
    );
  });
}
