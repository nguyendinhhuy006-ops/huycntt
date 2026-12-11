import { isOutstanding } from './domain.ts';
import type { Condition, Database, Maintenance, Role } from './domain.ts';
import { notify } from './notification-domain.ts';

export type RepairMode = 'internal' | 'external';
export type PlanInput = Pick<
  Maintenance,
  | 'assetId'
  | 'title'
  | 'type'
  | 'plannedDate'
  | 'assigneeId'
  | 'supplierId'
  | 'notes'
> &
  Pick<Partial<Maintenance>, 'mode' | 'expectedReturnDate'>;
export type Assignment = Pick<
  PlanInput,
  'assigneeId' | 'supplierId' | 'plannedDate' | 'mode' | 'expectedReturnDate'
>;
export const openMaintenance = (m: Maintenance) =>
  ['Chờ tiếp nhận', 'Đã lên lịch', 'Đang xử lý'].includes(m.status);
// Hồ sơ cũ suy ra hướng từ đơn vị đã lưu, không ghi đè dữ liệu người dùng.
export const repairMode = (
  m: Pick<Maintenance, 'mode' | 'supplierId'>,
): RepairMode => m.mode || (m.supplierId ? 'external' : 'internal');
export const repairStatus = (m: Maintenance) =>
  m.status === 'Đang xử lý'
    ? repairMode(m) === 'external'
      ? 'Đang sửa tại đơn vị'
      : 'Đang sửa nội bộ'
    : m.status === 'Đã lên lịch'
      ? m.acceptedAt
        ? 'Đã nhận phiếu'
        : 'Chờ nhận phiếu'
      : m.status;
export function mayOperate(m: Maintenance, role: Role, actorId: string) {
  return (
    m.assigneeId === actorId &&
    (role === 'staff' || (role === 'admin' && repairMode(m) === 'external'))
  );
}
function authorize(db: Database, role: Role, actorId: string) {
  if (
    role === 'lecturer' ||
    !db.people.some((p) => p.id === actorId && p.enabled && p.role === role)
  )
    throw new Error('Bạn không có quyền quản lý bảo trì.');
}
function validDate(value: string, label: string) {
  const d = new Date(value + 'T00:00:00Z');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(d.getTime()) ||
    d.toISOString().slice(0, 10) !== value
  )
    throw new Error(label + ' không hợp lệ.');
}
function validateBase(
  db: Database,
  input: Pick<PlanInput, 'assetId' | 'title' | 'type' | 'plannedDate'>,
) {
  if (!db.assets.some((a) => a.id === input.assetId && a.active))
    throw new Error('Chọn thiết bị đang được quản lý.');
  if (!input.title.trim() || !['Bảo dưỡng', 'Sửa chữa'].includes(input.type))
    throw new Error('Nhập nội dung và loại công việc hợp lệ.');
  validDate(input.plannedDate, 'Ngày dự kiến');
}
function validateAssignment(
  db: Database,
  input: Assignment,
  role: Role,
  actorId: string,
) {
  const mode = repairMode(input);
  if (input.mode && !['internal', 'external'].includes(input.mode))
    throw new Error('Hướng xử lý không hợp lệ.');
  const person = db.people.find((p) => p.id === input.assigneeId && p.enabled);
  if (
    !person ||
    (mode === 'internal'
      ? person.role !== 'staff'
      : !['admin', 'staff'].includes(person.role))
  )
    throw new Error(
      'Sửa nội bộ phải giao nhân viên thiết bị; gửi ngoài cần người theo dõi đang hoạt động.',
    );
  if (role === 'staff' && input.assigneeId !== actorId)
    throw new Error(
      'Nhân viên nhận việc phải tự theo dõi, không chuyển cho nhân viên khác.',
    );
  validDate(input.plannedDate, 'Ngày dự kiến');
  if (mode === 'external') {
    if (
      !input.supplierId ||
      !db.suppliers.some((s) => s.id === input.supplierId && s.active !== false)
    )
      throw new Error('Phải chọn đơn vị sửa chữa đang hoạt động.');
    // Hồ sơ cũ chưa có hạn nhận vẫn đọc được; phiếu mới gửi ngoài cần hạn nhận.
    if (input.mode === 'external' && !input.expectedReturnDate)
      throw new Error('Nhập ngày dự kiến nhận lại.');
    if (input.expectedReturnDate) {
      validDate(input.expectedReturnDate, 'Ngày dự kiến nhận lại');
      if (input.expectedReturnDate < input.plannedDate)
        throw new Error('Ngày nhận lại phải từ ngày dự kiến xử lý trở đi.');
    }
  } else if (input.supplierId)
    throw new Error('Phiếu sửa nội bộ không chọn đơn vị sửa chữa.');
}
function event(
  db: Database,
  m: Maintenance,
  actorId: string,
  action: string,
  detail: string,
  assignedOnly = false,
) {
  const at = new Date().toISOString();
  m.history = [...(m.history || []), { at, actorId, action, detail }];
  db.audit.unshift({
    id: crypto.randomUUID(),
    at,
    message: `${actorId} · ${m.id}: ${action} · ${detail}`,
  });
  const admins = db.people
    .filter((p) => p.role === 'admin' && p.enabled)
    .map((p) => p.id);
  const recipients = assignedOnly
    ? [m.assigneeId, m.requesterId || '', ...admins]
    : [m.requesterId || '', m.assigneeId, ...admins];
  notify(
    db,
    recipients,
    actorId,
    `${action} · ${m.id}`,
    `${m.assetId} · ${m.title}. ${detail}`,
    'maintenance',
    'maintenance?view=' + encodeURIComponent(m.id),
  );
}
export function requestMaintenance(
  db: Database,
  input: Pick<
    Maintenance,
    'assetId' | 'title' | 'type' | 'plannedDate' | 'notes'
  >,
  actorId: string,
): Database {
  if (
    !db.people.some(
      (p) => p.id === actorId && p.enabled && p.role === 'lecturer',
    )
  )
    throw new Error('Chỉ giảng viên đang hoạt động được gửi yêu cầu.');
  validateBase(db, input);
  if (
    db.maintenance?.some(
      (m) => m.assetId === input.assetId && openMaintenance(m),
    )
  )
    throw new Error('Thiết bị đã có yêu cầu hoặc phiếu bảo trì đang mở.');
  const next = structuredClone(db),
    now = new Date().toISOString();
  const m: Maintenance = {
    assetId: input.assetId,
    title: input.title.trim(),
    type: input.type,
    plannedDate: input.plannedDate,
    notes: input.notes.trim(),
    requesterId: actorId,
    id: 'BT-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
    status: 'Chờ tiếp nhận',
    assigneeId: '',
    supplierId: '',
    createdAt: now,
  };
  next.maintenance = [m, ...(next.maintenance || [])];
  // Hàng đợi tiếp nhận gửi đúng admin/nhân viên đang hoạt động, không gửi giảng viên khác.
  const recipients = next.people
    .filter((p) => p.enabled && p.role !== 'lecturer')
    .map((p) => p.id);
  const detail = 'Giảng viên gửi yêu cầu, chờ tiếp nhận và chọn hướng xử lý.';
  m.history = [{ at: now, actorId, action: 'Yêu cầu mới', detail }];
  next.audit.unshift({
    id: crypto.randomUUID(),
    at: now,
    message: `${actorId} gửi ${m.id}`,
  });
  notify(
    next,
    recipients,
    actorId,
    `Yêu cầu bảo trì mới · ${m.id}`,
    `${m.assetId} · ${m.title}`,
    'maintenance',
    'maintenance?view=' + m.id,
  );
  return next;
}
export function planMaintenance(
  db: Database,
  input: PlanInput,
  role: Role,
  actorId: string,
): Database {
  authorize(db, role, actorId);
  validateBase(db, input);
  validateAssignment(db, input, role, actorId);
  if (
    db.maintenance?.some(
      (m) => m.assetId === input.assetId && openMaintenance(m),
    )
  )
    throw new Error('Thiết bị đã có phiếu bảo trì chưa kết thúc.');
  const next = structuredClone(db);
  const m: Maintenance = {
    ...input,
    mode: repairMode(input),
    requesterId: actorId,
    title: input.title.trim(),
    notes: input.notes.trim(),
    id: 'BT-' + crypto.randomUUID().slice(0, 8).toUpperCase(),
    status: 'Đã lên lịch',
    createdAt: new Date().toISOString(),
  };
  next.maintenance = [m, ...(next.maintenance || [])];
  event(
    next,
    m,
    actorId,
    'Giao phiếu bảo trì',
    m.mode === 'internal'
      ? 'Giao nhân viên sửa nội bộ.'
      : 'Gửi đơn vị sửa chữa; chờ nhận phiếu và bàn giao.',
  );
  return next;
}
export function acceptMaintenance(
  db: Database,
  id: string,
  values: Assignment,
  role: Role,
  actorId: string,
): Database {
  authorize(db, role, actorId);
  const next = structuredClone(db),
    m = next.maintenance?.find((m) => m.id === id);
  if (!m || m.status !== 'Chờ tiếp nhận')
    throw new Error('Yêu cầu không còn chờ tiếp nhận.');
  validateBase(db, { ...m, ...values });
  validateAssignment(db, values, role, actorId);
  Object.assign(m, values, { mode: repairMode(values), status: 'Đã lên lịch' });
  if (m.assigneeId === actorId) m.acceptedAt = new Date().toISOString();
  event(
    next,
    m,
    actorId,
    'Đã tiếp nhận yêu cầu',
    repairMode(m) === 'internal'
      ? 'Lên lịch sửa nội bộ.'
      : 'Chọn đơn vị sửa chữa và lịch bàn giao.',
  );
  return next;
}
export function updateMaintenance(
  db: Database,
  id: string,
  action: 'receive' | 'start' | 'cancel' | 'complete',
  role: Role,
  actorId: string,
  values?: { cost: number; result: string; outcome: Condition },
): Database {
  authorize(db, role, actorId);
  const next = structuredClone(db),
    m = next.maintenance?.find((m) => m.id === id);
  if (!m) throw new Error('Không tìm thấy phiếu bảo trì.');
  if (
    action === 'cancel'
      ? role !== 'admin' && m.assigneeId !== actorId
      : !mayOperate(m, role, actorId)
  )
    throw new Error(
      'Chỉ người được phân công mới có quyền thực hiện thao tác này.',
    );
  const asset = next.assets.find((a) => a.id === m.assetId);
  if (!asset) throw new Error('Không tìm thấy thiết bị.');
  const now = new Date().toISOString();
  let title = '';
  let detail = '';
  if (action === 'receive') {
    if (m.status !== 'Đã lên lịch' || m.acceptedAt)
      throw new Error('Phiếu đã nhận hoặc không còn chờ nhận.');
    m.acceptedAt = now;
    title = 'Đã nhận phiếu';
    detail = 'Người được giao xác nhận nhận công việc.';
  } else if (action === 'start') {
    if (m.status !== 'Đã lên lịch')
      throw new Error('Chỉ bắt đầu phiếu đã lên lịch.');
    if (!asset.active) throw new Error('Thiết bị đã ngừng sử dụng.');
    if (
      next.loans.some(
        (l) =>
          isOutstanding(l) &&
          l.items.some((i) => i.assetId === asset.id && !i.returnedAt),
      )
    )
      throw new Error('Thiết bị đang được mượn. Cần nhận trả trước khi sửa.');
    if (!m.acceptedAt) throw new Error('Cần nhận phiếu trước khi bắt đầu.');
    if (
      repairMode(m) === 'external' &&
      (!m.supplierId ||
        !next.suppliers.some(
          (s) => s.id === m.supplierId && s.active !== false,
        ))
    )
      throw new Error(
        'Cần chọn đơn vị sửa chữa đang hoạt động trước khi bàn giao.',
      );
    if (
      next.maintenance?.some(
        (n) =>
          n.id !== id && n.assetId === asset.id && n.status === 'Đang xử lý',
      )
    )
      throw new Error('Thiết bị đang có công việc bảo trì khác.');
    m.status = 'Đang xử lý';
    m.startedAt = now;
    asset.condition = 'Bảo trì';
    if (repairMode(m) === 'external') m.sentAt = now;
    title =
      repairMode(m) === 'internal'
        ? 'Bắt đầu sửa nội bộ'
        : 'Đã gửi đơn vị sửa chữa';
    detail =
      repairMode(m) === 'internal'
        ? 'Nhân viên đang kiểm tra và sửa thiết bị.'
        : `Đơn vị: ${m.supplierId}. Dự kiến nhận lại: ${m.expectedReturnDate || 'Chưa cập nhật'}.`;
  } else if (action === 'cancel') {
    if (m.status !== 'Đã lên lịch')
      throw new Error('Chỉ hủy phiếu chưa bắt đầu.');
    m.status = 'Đã hủy';
    title = 'Đã hủy lịch';
    detail = 'Hồ sơ được giữ lại để đối chiếu.';
  } else {
    if (m.status !== 'Đang xử lý')
      throw new Error('Chỉ nghiệm thu công việc đang xử lý.');
    if (
      repairMode(m) === 'external' &&
      !next.suppliers.some((s) => s.id === m.supplierId)
    )
      throw new Error('Phiếu chưa có đơn vị sửa chữa.');
    if (
      !values ||
      !Number.isFinite(values.cost) ||
      values.cost < 0 ||
      values.cost > 1e12
    )
      throw new Error('Chi phí phải từ 0 đến 1.000 tỷ đồng.');
    if (!values.result.trim()) throw new Error('Nhập kết quả nghiệm thu.');
    if (!['Tốt', 'Hỏng'].includes(values.outcome))
      throw new Error('Chọn tình trạng tốt hoặc hỏng sau nghiệm thu.');
    Object.assign(m, {
      status: 'Hoàn tất',
      completedAt: now,
      cost: values.cost,
      result: values.result.trim(),
      outcome: values.outcome,
    });
    asset.condition = values.outcome;
    title = 'Hoàn tất bảo trì';
    detail = `${repairMode(m) === 'internal' ? 'Sửa nội bộ' : 'Đã nhận lại từ đơn vị'}. Kết quả: ${values.result.trim()} · ${values.outcome}.`;
  }
  event(next, m, actorId, title, detail);
  return next;
}
export function escalateMaintenance(
  db: Database,
  id: string,
  values: { supplierId: string; reason: string; expectedReturnDate: string },
  role: Role,
  actorId: string,
): Database {
  authorize(db, role, actorId);
  const next = structuredClone(db),
    m = next.maintenance?.find((m) => m.id === id);
  if (!m || !mayOperate(m, role, actorId) || role !== 'staff')
    throw new Error('Chỉ nhân viên được phân công mới có quyền chuyển đơn vị.');
  if (
    repairMode(m) !== 'internal' ||
    !['Đã lên lịch', 'Đang xử lý'].includes(m.status) ||
    !m.acceptedAt
  )
    throw new Error(
      'Cần nhận phiếu sửa nội bộ còn đang mở trước khi chuyển đơn vị.',
    );
  if (!values.reason.trim())
    throw new Error('Nhập lý do không thể sửa nội bộ.');
  if (
    !next.suppliers.some(
      (s) => s.id === values.supplierId && s.active !== false,
    )
  )
    throw new Error('Chọn đơn vị sửa chữa đang hoạt động.');
  validDate(values.expectedReturnDate, 'Ngày dự kiến nhận lại');
  const today = new Date().toLocaleDateString('en-CA');
  if (values.expectedReturnDate < today)
    throw new Error('Ngày nhận lại không được trước ngày chuyển đơn vị.');
  const asset = next.assets.find((a) => a.id === m.assetId && a.active);
  if (!asset) throw new Error('Thiết bị đã ngừng sử dụng.');
  if (
    next.loans.some(
      (l) =>
        isOutstanding(l) &&
        l.items.some((i) => i.assetId === m.assetId && !i.returnedAt),
    )
  )
    throw new Error('Thiết bị đang được mượn, cần nhận trả trước khi gửi sửa.');
  if (
    next.maintenance?.some(
      (n) =>
        n.id !== id && n.assetId === m.assetId && n.status === 'Đang xử lý',
    )
  )
    throw new Error('Thiết bị đang có công việc bảo trì khác.');
  const now = new Date().toISOString();
  Object.assign(m, {
    mode: 'external',
    supplierId: values.supplierId,
    expectedReturnDate: values.expectedReturnDate,
    escalationReason: values.reason.trim(),
    status: 'Đang xử lý',
    startedAt: m.startedAt || now,
    sentAt: now,
  });
  asset.condition = 'Bảo trì';
  event(
    next,
    m,
    actorId,
    'Chuyển đơn vị sửa chữa',
    `Lý do: ${m.escalationReason}. Đơn vị: ${m.supplierId}. Dự kiến nhận: ${m.expectedReturnDate}.`,
  );
  return next;
}
export function reassignMaintenance(
  db: Database,
  id: string,
  assigneeId: string,
  role: Role,
  actorId: string,
  supplierId?: string,
): Database {
  authorize(db, role, actorId);
  if (role !== 'admin')
    throw new Error('Chỉ quản trị viên được phân công lại công việc.');
  const next = structuredClone(db),
    m = next.maintenance?.find((m) => m.id === id);
  if (!m || !['Đã lên lịch', 'Đang xử lý'].includes(m.status))
    throw new Error('Chỉ phân công lại phiếu còn đang xử lý.');
  const unit = supplierId ?? m.supplierId;
  const mode = m.mode || repairMode({ supplierId: unit });
  const person = next.people.find((p) => p.id === assigneeId && p.enabled);
  if (
    !person ||
    (mode === 'internal'
      ? person.role !== 'staff'
      : !['staff', 'admin'].includes(person.role))
  )
    throw new Error('Chọn người phụ trách hợp lệ cho hướng xử lý.');
  if (
    mode === 'external' &&
    (!unit ||
      !next.suppliers.some(
        (s) => s.id === unit && (s.active !== false || m.supplierId === unit),
      ))
  )
    throw new Error('Phải chọn đơn vị sửa chữa đang hoạt động.');
  if (m.status === 'Đang xử lý' && m.supplierId && unit !== m.supplierId)
    throw new Error('Không đổi đơn vị sau khi đã bàn giao.');
  if (mode === 'internal' && unit)
    throw new Error(
      'Dùng thao tác chuyển đơn vị để lưu lý do và lịch sử sửa nội bộ.',
    );
  const changed = m.assigneeId !== assigneeId;
  m.assigneeId = assigneeId;
  m.supplierId = unit;
  m.mode = mode;
  if (changed && m.status === 'Đã lên lịch') delete m.acceptedAt;
  event(
    next,
    m,
    actorId,
    'Phân công lại',
    `Người phụ trách: ${assigneeId}.`,
    true,
  );
  return next;
}
