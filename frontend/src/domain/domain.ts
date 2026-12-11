import { notify } from './notification-domain.ts';
export type Role = 'admin' | 'staff' | 'lecturer';
export type Condition = 'Tốt' | 'Hỏng' | 'Bảo trì';
export type LoanStatus =
  | 'Chờ duyệt'
  | 'Đã duyệt'
  | 'Đang mượn'
  | 'Trả một phần'
  | 'Hoàn tất'
  | 'Từ chối'
  | 'Đã hủy';
export interface Asset {
  id: string;
  name: string;
  category: string;
  room: string;
  serial: string;
  supplier: string;
  condition: Condition;
  active: boolean;
  quantity?: number;
}
export interface LoanItem {
  assetId: string;
  returnedAt?: string;
  condition?: Condition;
}
export interface Loan {
  id: string;
  borrowerId: string;
  borrower: string;
  purpose: string;
  date: string;
  due: string;
  status: LoanStatus;
  items: LoanItem[];
  handedAt?: string;
  createdAt?: string;
}
export interface Entry {
  id: string;
  name: string;
  detail: string;
}
export interface Room extends Entry {
  building?: string;
  floor?: string;
  capacity?: number;
  roomStatus?: 'Đang sử dụng' | 'Bảo trì' | 'Ngừng sử dụng';
}
export interface CatalogEntry extends Entry {
  active?: boolean;
  code?: string;
  unit?: string;
  warrantyMonths?: number;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  website?: string;
  taxCode?: string;
  createdAt?: string;
  updatedAt?: string;
}
export interface Person extends Entry {
  role: Role;
  enabled: boolean;
  email?: string;
  phone?: string;
  position?: string;
  username?: string;
  hasAccount?: boolean;
  accountPassword?: string;
}
export interface Audit {
  id: string;
  at: string;
  message: string;
}
export interface Maintenance {
  requesterId?: string;
  id: string;
  assetId: string;
  title: string;
  type: 'Bảo dưỡng' | 'Sửa chữa';
  plannedDate: string;
  assigneeId: string;
  supplierId: string;
  notes: string;
  status:
    | 'Chờ tiếp nhận'
    | 'Đã lên lịch'
    | 'Đang xử lý'
    | 'Hoàn tất'
    | 'Đã hủy';
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  cost?: number;
  result?: string;
  outcome?: Condition;
  mode?: 'internal' | 'external';
  acceptedAt?: string;
  sentAt?: string;
  expectedReturnDate?: string;
  escalationReason?: string;
  history?: { at: string; actorId: string; action: string; detail: string }[];
}
export interface AppNotification {
  id: string;
  recipientId: string;
  title: string;
  message: string;
  category: 'maintenance' | 'loan' | 'system';
  href: string;
  createdAt: string;
  readAt?: string;
}
export interface Database {
  assets: Asset[];
  loans: Loan[];
  rooms: Room[];
  categories: CatalogEntry[];
  suppliers: CatalogEntry[];
  people: Person[];
  audit: Audit[];
  maintenance?: Maintenance[];
  notifications?: AppNotification[];
}
export const roles: Record<Role, string> = {
  admin: 'Quản trị viên',
  staff: 'Nhân viên thiết bị',
  lecturer: 'Giảng viên',
};
export const demoPeople: Record<Role, string> = {
  admin: 'ND-01',
  staff: 'ND-02',
  lecturer: 'ND-03',
};
export const isOutstanding = (loan: Loan) =>
  ['Đang mượn', 'Trả một phần'].includes(loan.status);
export const isOverdue = (loan: Loan, now = new Date()) =>
  isOutstanding(loan) && new Date(loan.due).getTime() < now.getTime();
export function availableQuantity(db: Database, id: string) {
  const asset = db.assets.find((a) => a.id === id);
  if (
    !asset?.active ||
    asset.condition !== 'Tốt' ||
    db.maintenance?.some((m) => m.assetId === id && m.status === 'Đang xử lý')
  )
    return 0;
  const held = db.loans
    .filter(isOutstanding)
    .reduce(
      (n, l) =>
        n + l.items.filter((i) => i.assetId === id && !i.returnedAt).length,
      0,
    );
  return Math.max(0, (asset.quantity ?? 1) - held);
}
export function available(db: Database, id: string) {
  return availableQuantity(db, id) > 0;
}
export function assetState(db: Database, a: Asset) {
  return !a.active
    ? 'Ngừng sử dụng'
    : db.maintenance?.some(
          (m) => m.assetId === a.id && m.status === 'Đang xử lý',
        )
      ? 'Bảo trì'
      : a.condition !== 'Tốt'
        ? a.condition
        : available(db, a.id)
          ? 'Sẵn sàng'
          : 'Đang mượn';
}
export function transition(
  db: Database,
  id: string,
  action: 'approve' | 'reject' | 'handover' | 'cancel' | 'return',
  actor: Role,
  returns: { assetId: string; condition: Condition }[] = [],
  actorId = demoPeople[actor],
): Database {
  const next = structuredClone(db);
  const loan = next.loans.find((l) => l.id === id);
  if (!loan) throw new Error('Không tìm thấy phiếu mượn.');
  if (
    actor === 'lecturer' &&
    (action !== 'cancel' || loan.borrowerId !== actorId)
  )
    throw new Error('Bạn không có quyền thực hiện thao tác này.');
  if (action === 'approve' || action === 'reject') {
    if (loan.status !== 'Chờ duyệt')
      throw new Error('Phiếu không còn ở trạng thái chờ duyệt.');
    loan.status = action === 'approve' ? 'Đã duyệt' : 'Từ chối';
  } else if (action === 'cancel') {
    if (!['Chờ duyệt', 'Đã duyệt'].includes(loan.status))
      throw new Error('Chỉ có thể hủy phiếu trước khi bàn giao.');
    loan.status = 'Đã hủy';
  } else if (action === 'handover') {
    if (loan.status !== 'Đã duyệt')
      throw new Error('Cần duyệt phiếu trước khi bàn giao.');
    if (!loan.items.every((i) => available(next, i.assetId)))
      throw new Error(
        'Thiết bị không còn khả dụng. Hãy kiểm tra lại trước khi bàn giao.',
      );
    loan.status = 'Đang mượn';
    loan.handedAt = new Date().toISOString();
  } else {
    if (!isOutstanding(loan))
      throw new Error('Phiếu không ở trạng thái đang mượn.');
    if (!returns.length) throw new Error('Chọn ít nhất một thiết bị cần trả.');
    if (new Set(returns.map((r) => r.assetId)).size !== returns.length)
      throw new Error('Thiết bị trả bị trùng.');
    for (const r of returns) {
      const item = loan.items.find(
        (i) => i.assetId === r.assetId && !i.returnedAt,
      );
      if (!item) throw new Error('Thiết bị đã trả hoặc không thuộc phiếu.');
      if (!['Tốt', 'Hỏng', 'Bảo trì'].includes(r.condition))
        throw new Error('Tình trạng không hợp lệ.');
      item.returnedAt = new Date().toISOString();
      item.condition = r.condition;
      const asset = next.assets.find((a) => a.id === r.assetId);
      if (asset) asset.condition = r.condition;
    }
    loan.status = loan.items.every((i) => i.returnedAt)
      ? 'Hoàn tất'
      : 'Trả một phần';
  }
  next.audit.unshift({
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    message: `${roles[actor]} cập nhật ${id}: ${loan.status}`,
  });
  notify(
    next,
    [
      loan.borrowerId,
      ...next.people
        .filter((p) => p.enabled && p.role !== 'lecturer')
        .map((p) => p.id),
    ],
    actorId,
    `Cập nhật ${loan.id}: ${loan.status}`,
    loan.purpose,
    'loan',
    'loans/' + loan.id,
  );
  return next;
}
export function createLoan(
  db: Database,
  values: Omit<Loan, 'id' | 'status'>,
  actorId = values.borrowerId,
): Database {
  if (!db.people.some((p) => p.id === values.borrowerId && p.enabled))
    throw new Error('Người mượn không tồn tại hoặc hồ sơ đã bị khóa.');
  if (!values.borrower.trim() || !values.purpose.trim())
    throw new Error('Điền người mượn và mục đích sử dụng.');
  if (
    !Number.isFinite(Date.parse(values.date)) ||
    !Number.isFinite(Date.parse(values.due)) ||
    Date.parse(values.due) <= Date.parse(values.date)
  )
    throw new Error('Hạn trả phải sau thời gian nhận.');
  if (
    !values.items.length ||
    new Set(values.items.map((i) => i.assetId)).size !== values.items.length
  )
    throw new Error('Chọn thiết bị, không được trùng tài sản.');
  if (!values.items.every((i) => available(db, i.assetId)))
    throw new Error('Một thiết bị đã không còn khả dụng.');
  const next = structuredClone(db);
  const loan = {
    ...values,
    id: `PM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    status: 'Chờ duyệt' as const,
    createdAt: new Date().toISOString(),
  };
  next.loans.unshift(loan);
  next.audit.unshift({
    id: crypto.randomUUID(),
    at: loan.createdAt,
    message: `Tạo yêu cầu ${loan.id} · ${loan.borrower}`,
  });
  notify(
    next,
    [
      loan.borrowerId,
      ...next.people
        .filter((p) => p.enabled && p.role !== 'lecturer')
        .map((p) => p.id),
    ],
    actorId,
    `Yêu cầu mượn mới · ${loan.id}`,
    `${loan.borrower} · ${loan.purpose}`,
    'loan',
    'loans/' + loan.id,
  );
  return next;
}
export function csvCell(value: unknown) {
  const s = String(value ?? '');
  return (
    '"' + (/^[\s]*[=+\-@]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"'
  );
}
