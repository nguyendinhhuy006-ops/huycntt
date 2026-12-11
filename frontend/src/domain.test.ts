// Chạy trực tiếp với Node 24: npm test
// @ts-ignore Node test types are not needed by the application build.
import { test } from 'node:test';
// @ts-ignore
import assert from 'node:assert/strict';
import { seed } from './domain/seed.ts';
import {
  available,
  availableQuantity,
  createLoan,
  csvCell,
  isOverdue,
  transition,
} from './domain/domain.ts';
import {
  contactHref,
  missingCatalogInfo,
  relatedAssets,
  saveCatalog,
  upgradeCatalogs,
} from './domain/catalog-domain.ts';
import {
  filterReportLoans,
  savePerson,
  saveRoom,
} from './domain/workspace-domain.ts';
import {
  acceptMaintenance,
  escalateMaintenance,
  planMaintenance,
  reassignMaintenance,
  requestMaintenance,
  updateMaintenance,
} from './domain/maintenance-domain.ts';
import {
  authenticate,
  canAccess,
  canCommit,
  demoPassword,
  sessionPerson,
} from './domain/auth.ts';
import { markNotificationsRead } from './domain/notification-domain.ts';

test('thiết bị theo số lượng giữ tồn, mỗi phiếu dùng một đơn vị và trả giải phóng đúng đơn vị', () => {
  let db = structuredClone(seed);
  db.assets.find((a) => a.id === 'TB-001')!.quantity = 2;
  for (let i = 0; i < 2; i++) {
    db = createLoan(
      db,
      {
        borrowerId: 'ND-03',
        borrower: 'Trần Minh Anh',
        purpose: 'Mượn một đơn vị',
        date: '2026-11-20T08:00',
        due: '2026-11-20T17:00',
        items: [{ assetId: 'TB-001' }],
      },
      'ND-03',
    );
    const id = db.loans[0].id;
    db = transition(db, id, 'approve', 'staff');
    db = transition(db, id, 'handover', 'staff');
  }
  assert.equal(availableQuantity(db, 'TB-001'), 0);
  assert.equal(db.assets.find((a) => a.id === 'TB-001')!.quantity, 2);
  const outstanding = db.loans.find(
    (l) =>
      l.status === 'Đang mượn' && l.items.some((i) => i.assetId === 'TB-001'),
  )!;
  db = transition(db, outstanding.id, 'return', 'staff', [
    { assetId: 'TB-001', condition: 'Tốt' },
  ]);
  assert.equal(availableQuantity(db, 'TB-001'), 1);
});

test('lập phiếu mượn hộ báo người mượn, hủy phiếu của mình vẫn qua kiểm tra quyền', () => {
  const db = createLoan(
    seed,
    {
      borrowerId: 'ND-03',
      borrower: 'Trần Minh Anh',
      purpose: 'Nhân viên tạo hộ',
      date: '2026-11-15T08:00',
      due: '2026-11-15T17:00',
      items: [{ assetId: 'TB-001' }],
    },
    'ND-02',
  );
  assert.ok(db.notifications?.some((n) => n.recipientId === 'ND-03'));
  assert.ok(!db.notifications?.some((n) => n.recipientId === 'ND-02'));
  const canceled = transition(seed, 'PM-0261', 'cancel', 'lecturer');
  assert.equal(
    canCommit(
      seed.people.find((p) => p.id === 'ND-03'),
      seed,
      canceled,
    ),
    true,
  );
});

test('mượn trả phát thông báo đúng người, không báo giảng viên khác hoặc nhân đôi khi lặp thao tác', () => {
  const db = transition(seed, 'PM-0261', 'approve', 'staff');
  assert.ok(
    db.notifications?.some(
      (n) =>
        n.recipientId === 'ND-03' &&
        n.category === 'loan' &&
        n.href === 'loans/PM-0261',
    ),
  );
  assert.ok(!db.notifications?.some((n) => n.recipientId === 'ND-04'));
  assert.throws(
    () => transition(db, 'PM-0261', 'approve', 'staff'),
    /chờ duyệt/,
  );
  const staffUnread = db.notifications?.filter(
    (n) => n.recipientId === 'ND-01' && !n.readAt,
  ).length;
  const read = markNotificationsRead(db, 'ND-03');
  assert.equal(
    read.notifications?.filter((n) => n.recipientId === 'ND-01' && !n.readAt)
      .length,
    staffUnread,
  );
  assert.equal(
    canCommit(
      seed.people.find((p) => p.id === 'ND-03'),
      db,
      read,
    ),
    true,
  );
});

test('sửa nội bộ không cần đơn vị, phải nhận phiếu, hoàn tất tốt mới khả dụng', () => {
  let db = planMaintenance(
    seed,
    {
      ...maintenanceInput,
      mode: 'internal',
      supplierId: '',
      expectedReturnDate: undefined,
    },
    'admin',
    'ND-01',
  );
  const id = db.maintenance![0].id;
  assert.throws(
    () => updateMaintenance(db, id, 'start', 'staff', 'ND-02'),
    /nhận phiếu/,
  );
  assert.ok(
    db.notifications?.some(
      (n) => n.recipientId === 'ND-02' && n.href === 'maintenance?view=' + id,
    ),
  );
  db = startAssigned(db, id);
  assert.equal(available(db, 'TB-001'), false);
  db = updateMaintenance(db, id, 'complete', 'staff', 'ND-02', {
    cost: 50000,
    result: 'Thay đầu nối, kiểm tra đạt',
    outcome: 'Tốt',
  });
  assert.equal(available(db, 'TB-001'), true);
  assert.equal(db.maintenance![0].mode, 'internal');
  assert.equal(db.maintenance![0].supplierId, '');
  assert.equal(db.maintenance![0].history?.length, 4);
});
test('không sửa nội bộ được thì chuyển đơn vị giữ lịch sử, lý do và chặn lặp', () => {
  let db = planMaintenance(
    seed,
    {
      ...maintenanceInput,
      mode: 'internal',
      supplierId: '',
      expectedReturnDate: undefined,
    },
    'admin',
    'ND-01',
  );
  const id = db.maintenance![0].id;
  db = startAssigned(db, id);
  const values = {
    supplierId: 'NCC-01',
    reason: 'Đã kiểm tra, cần thay bo mạch không có linh kiện',
    expectedReturnDate: '2099-12-31',
  };
  assert.throws(
    () =>
      escalateMaintenance(db, id, { ...values, reason: '' }, 'staff', 'ND-02'),
    /lý do/,
  );
  assert.throws(
    () => escalateMaintenance(db, id, values, 'admin', 'ND-01'),
    /được phân công/,
  );
  const started = db.maintenance![0].startedAt;
  db = escalateMaintenance(db, id, values, 'staff', 'ND-02');
  const m = db.maintenance![0];
  assert.equal(m.startedAt, started);
  assert.ok(m.sentAt);
  assert.equal(m.mode, 'external');
  assert.equal(m.history?.length, 4);
  assert.equal(available(db, 'TB-001'), false);
  assert.throws(
    () => escalateMaintenance(db, id, values, 'staff', 'ND-02'),
    /còn đang mở/,
  );
  db = updateMaintenance(db, id, 'complete', 'staff', 'ND-02', {
    cost: 900000,
    result: 'Đơn vị thay bo mạch',
    outcome: 'Hỏng',
  });
  assert.equal(available(db, 'TB-001'), false);
});
test('admin gửi thẳng đơn vị và theo dõi giao nhận, không được tự sửa nội bộ', () => {
  let db = planMaintenance(
    seed,
    { ...maintenanceInput, assigneeId: 'ND-01' },
    'admin',
    'ND-01',
  );
  const id = db.maintenance![0].id;
  db = updateMaintenance(db, id, 'receive', 'admin', 'ND-01');
  db = updateMaintenance(db, id, 'start', 'admin', 'ND-01');
  assert.ok(db.maintenance![0].sentAt);
  db = updateMaintenance(db, id, 'complete', 'admin', 'ND-01', {
    cost: 100,
    result: 'Đã nhận lại từ đơn vị',
    outcome: 'Tốt',
  });
  assert.equal(available(db, 'TB-001'), true);
});
test('thông báo đúng tài khoản, chỉ đọc của mình và giao lại không báo người cũ', () => {
  let db = planMaintenance(
    seed,
    { ...maintenanceInput, mode: 'internal', supplierId: '' },
    'admin',
    'ND-01',
  );
  const n = db.notifications!.find((n) => n.recipientId === 'ND-02')!;
  assert.throws(() => markNotificationsRead(db, 'ND-03', [n.id]), /quyền/);
  const read = markNotificationsRead(db, 'ND-02', [n.id]);
  assert.ok(read.notifications!.find((x) => x.id === n.id)?.readAt);
  assert.equal(db.notifications!.find((x) => x.id === n.id)?.readAt, undefined);
  assert.equal(
    canCommit(
      seed.people.find((p) => p.id === 'ND-02'),
      db,
      read,
    ),
    true,
  );
  const forged = structuredClone(read);
  forged.notifications![0].recipientId = 'ND-03';
  assert.equal(
    canCommit(
      seed.people.find((p) => p.id === 'ND-02'),
      db,
      forged,
    ),
    false,
  );
  db.people.push({
    id: 'NV-OTHER',
    name: 'Nhân viên mới',
    enabled: true,
    role: 'staff',
    detail: 'Thiết bị',
  });
  const count = db.notifications!.length;
  db = reassignMaintenance(
    db,
    db.maintenance![0].id,
    'NV-OTHER',
    'admin',
    'ND-01',
  );
  const fresh = db.notifications!.slice(0, db.notifications!.length - count);
  assert.ok(fresh.some((n) => n.recipientId === 'NV-OTHER'));
  assert.ok(!fresh.some((n) => n.recipientId === 'ND-02'));
  assert.ok(!fresh.some((n) => n.recipientId === 'ND-04'));
});

test('đăng nhập lấy danh tính và quyền từ hồ sơ, chặn sai mật khẩu, khóa và hết hạn', () => {
  const session = authenticate(seed, 'admin', demoPassword);
  assert.equal(session.personId, 'ND-01');
  assert.equal(sessionPerson(seed, session)?.role, 'admin');
  assert.equal(sessionPerson(seed, session, session.expiresAt), undefined);
  assert.throws(() => authenticate(seed, 'admin', 'sai'), /không đúng/);
  const locked = structuredClone(seed);
  locked.people.find((p) => p.id === 'ND-01')!.enabled = false;
  assert.throws(
    () => authenticate(locked, 'admin', demoPassword),
    /đã bị khóa/,
  );
  assert.equal(sessionPerson(locked, session), undefined);
  assert.equal(canAccess('staff', 'people'), false);
  assert.equal(canAccess('lecturer', 'maintenance'), true);
});
test('tầng lưu chặn nhân viên sửa quyền, giảng viên sửa tài sản hoặc phiếu người khác', () => {
  const staff = seed.people.find((p) => p.id === 'ND-02')!,
    lecturer = seed.people.find((p) => p.id === 'ND-03')!;
  const next = structuredClone(seed);
  next.people[0].role = 'lecturer';
  assert.equal(canCommit(staff, seed, next), false);
  const asset = structuredClone(seed);
  asset.assets[0].name = 'Đổi';
  assert.equal(canCommit(lecturer, seed, asset), false);
  const loan = structuredClone(seed);
  loan.loans.find((l) => l.borrowerId !== lecturer.id)!.status = 'Đã hủy';
  assert.equal(canCommit(lecturer, seed, loan), false);
  assert.equal(canCommit(undefined, seed, seed), false);
  assert.equal(canCommit(staff, seed, asset), true);
});

const startAssigned = (db: typeof seed, id: string) =>
  updateMaintenance(
    updateMaintenance(db, id, 'receive', 'staff', 'ND-02'),
    id,
    'start',
    'staff',
    'ND-02',
  );
const maintenanceInput = {
  assetId: 'TB-001',
  title: 'Vệ sinh máy chiếu',
  type: 'Bảo dưỡng' as const,
  plannedDate: '2026-11-15',
  assigneeId: 'ND-02',
  supplierId: 'NCC-01',
  notes: '',
  mode: 'external' as const,
  expectedReturnDate: '2099-12-31',
};
test('bảo trì bắt buộc đơn vị sửa chữa, nhân viên theo dõi không chuyển cho nhân viên khác', () => {
  assert.throws(
    () =>
      planMaintenance(
        seed,
        { ...maintenanceInput, supplierId: '' },
        'staff',
        'ND-02',
      ),
    /đơn vị sửa chữa/,
  );
  const other = structuredClone(seed);
  other.people.push({
    id: 'NV-OTHER',
    role: 'staff',
    enabled: true,
    name: 'Nhân viên khác',
    detail: 'Phòng thiết bị',
  });
  assert.throws(
    () =>
      planMaintenance(
        other,
        { ...maintenanceInput, assigneeId: 'NV-OTHER' },
        'staff',
        'ND-02',
      ),
    /không chuyển/,
  );
  const legacy = planMaintenance(seed, maintenanceInput, 'staff', 'ND-02');
  const id = legacy.maintenance![0].id;
  legacy.maintenance![0].supplierId = '';
  assert.throws(() => startAssigned(legacy, id), /đơn vị sửa chữa/);
  const fixed = reassignMaintenance(
    legacy,
    id,
    'ND-02',
    'admin',
    'ND-01',
    'NCC-01',
  );
  const sent = startAssigned(fixed, id);
  assert.ok(sent.maintenance![0].startedAt);
  assert.equal(sent.maintenance![0].supplierId, 'NCC-01');
  assert.equal(available(sent, 'TB-001'), false);
  assert.throws(
    () => reassignMaintenance(sent, id, 'ND-02', 'admin', 'ND-01', 'NCC-02'),
    /không đổi đơn vị/i,
  );
});
test('quản trị chỉ phân công, chỉ nhân viên được giao mới xử lý bảo trì', () => {
  assert.throws(
    () =>
      planMaintenance(
        seed,
        {
          ...maintenanceInput,
          mode: 'internal',
          supplierId: '',
          assigneeId: 'ND-01',
        },
        'admin',
        'ND-01',
      ),
    /nhân viên thiết bị/,
  );
  const db = planMaintenance(seed, maintenanceInput, 'admin', 'ND-01'),
    id = db.maintenance![0].id;
  assert.throws(
    () => updateMaintenance(db, id, 'start', 'admin', 'ND-01'),
    /được phân công/,
  );
  const other = structuredClone(db);
  other.people.push({
    id: 'NV-OTHER',
    name: 'Nhân viên khác',
    role: 'staff',
    enabled: true,
    detail: 'Thiết bị',
  });
  assert.throws(
    () => updateMaintenance(other, id, 'start', 'staff', 'NV-OTHER'),
    /được phân công/,
  );
  const running = startAssigned(db, id);
  assert.throws(
    () =>
      updateMaintenance(running, id, 'complete', 'admin', 'ND-01', {
        cost: 0,
        result: 'Tự sửa',
        outcome: 'Tốt',
      }),
    /được phân công/,
  );
  const legacy = structuredClone(db);
  legacy.maintenance![0].assigneeId = 'ND-01';
  const fixed = reassignMaintenance(legacy, id, 'ND-02', 'admin', 'ND-01');
  assert.equal(fixed.maintenance![0].assigneeId, 'ND-02');
  assert.equal(fixed.maintenance![0].status, 'Đã lên lịch');
  assert.deepEqual(fixed.assets, legacy.assets);
  assert.throws(
    () => reassignMaintenance(other, id, 'NV-OTHER', 'staff', 'NV-OTHER'),
    /quản trị viên/,
  );
});
test('giảng viên gửi yêu cầu, không đổi tài sản hoặc tự tiếp nhận và nghiệm thu', () => {
  const db = requestMaintenance(seed, maintenanceInput, 'ND-03'),
    m = db.maintenance![0],
    person = seed.people.find((p) => p.id === 'ND-03')!;
  assert.equal(m.status, 'Chờ tiếp nhận');
  assert.equal(m.requesterId, 'ND-03');
  assert.equal(m.assigneeId, '');
  assert.deepEqual(db.assets, seed.assets);
  assert.equal(canCommit(person, seed, db), true);
  assert.throws(
    () => requestMaintenance(db, maintenanceInput, 'ND-03'),
    /đang mở/,
  );
  assert.throws(
    () => acceptMaintenance(db, m.id, maintenanceInput, 'lecturer', 'ND-03'),
    /quyền/,
  );
  assert.throws(
    () =>
      updateMaintenance(db, m.id, 'complete', 'lecturer', 'ND-03', {
        cost: 0,
        result: 'Tự nghiệm thu',
        outcome: 'Tốt',
      }),
    /quyền/,
  );
  const forged = structuredClone(db);
  forged.maintenance![0].status = 'Đã lên lịch';
  assert.equal(canCommit(person, seed, forged), false);
  const other = structuredClone(db);
  other.maintenance![0].requesterId = 'ND-04';
  assert.equal(canCommit(person, seed, other), false);
  const accepted = acceptMaintenance(
    db,
    m.id,
    maintenanceInput,
    'staff',
    'ND-02',
  );
  assert.equal(accepted.maintenance![0].status, 'Đã lên lịch');
  assert.equal(accepted.maintenance![0].requesterId, 'ND-03');
  assert.equal(canCommit(person, db, accepted), false);
  assert.throws(
    () => acceptMaintenance(accepted, m.id, maintenanceInput, 'staff', 'ND-02'),
    /không còn/,
  );
});
test('bảo trì chặn quyền, phiếu trùng và xung đột khi bắt đầu', () => {
  assert.throws(
    () => planMaintenance(seed, maintenanceInput, 'lecturer', 'ND-03'),
    /quyền/,
  );
  const db = planMaintenance(seed, maintenanceInput, 'admin', 'ND-01');
  assert.throws(
    () => planMaintenance(db, maintenanceInput, 'admin', 'ND-01'),
    /chưa kết thúc/,
  );
  db.loans.push({
    id: 'CHECK',
    borrowerId: 'ND-03',
    borrower: 'Test',
    purpose: 'Test',
    date: '2026-11-10',
    due: '2026-11-11',
    status: 'Đang mượn',
    items: [{ assetId: 'TB-001' }],
  });
  assert.throws(
    () =>
      updateMaintenance(db, db.maintenance![0].id, 'start', 'staff', 'ND-02'),
    /đang được mượn/,
  );
  assert.equal(
    db.assets.find((a) => a.id === 'TB-001')!.condition,
    seed.assets.find((a) => a.id === 'TB-001')!.condition,
  );
});
test('bảo trì nghiệm thu giữ lịch sử và chỉ trả lại khả dụng khi thiết bị tốt', () => {
  let db = planMaintenance(seed, maintenanceInput, 'staff', 'ND-02');
  const id = db.maintenance![0].id;
  db = startAssigned(db, id);
  assert.equal(available(db, 'TB-001'), false);
  const tampered = structuredClone(db);
  tampered.assets.find((a) => a.id === 'TB-001')!.condition = 'Tốt';
  assert.equal(available(tampered, 'TB-001'), false);
  assert.throws(
    () => updateMaintenance(db, id, 'cancel', 'admin', 'ND-01'),
    /Chỉ hủy/,
  );
  assert.throws(
    () =>
      updateMaintenance(db, id, 'complete', 'staff', 'ND-02', {
        cost: -1,
        result: 'Xong',
        outcome: 'Tốt',
      }),
    /Chi phí/,
  );
  db = updateMaintenance(db, id, 'complete', 'staff', 'ND-02', {
    cost: 250000,
    result: 'Hoạt động tốt',
    outcome: 'Tốt',
  });
  assert.equal(available(db, 'TB-001'), true);
  assert.equal(db.maintenance![0].cost, 250000);
  assert.ok(db.maintenance![0].completedAt);
  assert.throws(
    () =>
      updateMaintenance(db, id, 'complete', 'staff', 'ND-02', {
        cost: 0,
        result: 'Lặp',
        outcome: 'Tốt',
      }),
    /đang xử lý/,
  );
});
test('hủy lịch không đổi tình trạng, nghiệm thu hỏng không cho mượn', () => {
  let db = planMaintenance(seed, maintenanceInput, 'admin', 'ND-01');
  const id = db.maintenance![0].id;
  const canceled = updateMaintenance(db, id, 'cancel', 'admin', 'ND-01');
  assert.equal(canceled.maintenance![0].status, 'Đã hủy');
  assert.deepEqual(canceled.assets, db.assets);
  db = startAssigned(db, id);
  db = updateMaintenance(db, id, 'complete', 'staff', 'ND-02', {
    cost: 0,
    result: 'Không sửa được',
    outcome: 'Hỏng',
  });
  assert.equal(available(db, 'TB-001'), false);
});

test('bàn giao kiểm tra lại khả dụng giữa hai phiếu', () => {
  let db = transition(seed, 'PM-0261', 'approve', 'staff');
  db = createLoan(db, {
    borrowerId: 'ND-04',
    borrower: 'Lê Hoàng Nam',
    purpose: 'Giảng dạy',
    date: '2026-11-11T08:00',
    due: '2026-11-11T17:00',
    items: [{ assetId: 'TB-001' }],
  });
  const second = db.loans[0].id;
  db = transition(db, second, 'approve', 'staff');
  db = transition(db, 'PM-0261', 'handover', 'staff');
  assert.equal(available(db, 'TB-001'), false);
  assert.throws(() => transition(db, second, 'handover', 'staff'), /khả dụng/);
});
test('trả một phần giữ tài sản còn mượn; trả hỏng không làm sẵn sàng', () => {
  let db = transition(seed, 'PM-0260', 'return', 'staff', [
    { assetId: 'TB-002', condition: 'Hỏng' },
  ]);
  assert.equal(
    db.loans.find((l) => l.id === 'PM-0260')?.status,
    'Trả một phần',
  );
  assert.equal(available(db, 'TB-002'), false);
  assert.equal(available(db, 'TB-006'), false);
  assert.throws(
    () =>
      transition(db, 'PM-0260', 'return', 'staff', [
        { assetId: 'TB-002', condition: 'Tốt' },
      ]),
    /đã trả/,
  );
  db = transition(db, 'PM-0260', 'return', 'staff', [
    { assetId: 'TB-006', condition: 'Tốt' },
  ]);
  assert.equal(db.loans.find((l) => l.id === 'PM-0260')?.status, 'Hoàn tất');
  assert.equal(available(db, 'TB-006'), true);
  assert.equal(seed.loans.find((l) => l.id === 'PM-0260')?.status, 'Đang mượn');
});
test('giảng viên không được duyệt hoặc hủy phiếu của người khác', () => {
  assert.throws(
    () => transition(seed, 'PM-0261', 'approve', 'lecturer'),
    /quyền/,
  );
  const db = structuredClone(seed);
  db.loans[0].borrowerId = 'ND-04';
  assert.throws(() => transition(db, 'PM-0261', 'cancel', 'lecturer'), /quyền/);
  assert.equal(
    transition(seed, 'PM-0261', 'cancel', 'lecturer').loans[0].status,
    'Đã hủy',
  );
});
test('kiểm tra hạn trả và tài sản trùng khi tạo phiếu', () => {
  const base = {
    borrowerId: 'ND-03',
    borrower: 'Anh',
    purpose: 'Giảng dạy',
    date: '2026-11-11T10:00',
    due: '2026-11-11T09:00',
    items: [{ assetId: 'TB-001' }],
  };
  assert.throws(() => createLoan(seed, base), /Hạn trả/);
  assert.throws(
    () =>
      createLoan(seed, {
        ...base,
        due: '2026-11-11T17:00',
        items: [{ assetId: 'TB-001' }, { assetId: 'TB-001' }],
      }),
    /trùng/,
  );
});
test('quá hạn là thuộc tính suy ra và không áp dụng phiếu hoàn tất', () => {
  const loan = seed.loans.find((l) => l.id === 'PM-0259')!;
  assert.equal(isOverdue(loan, new Date('2026-11-10T10:00')), true);
  assert.equal(
    isOverdue({ ...loan, status: 'Hoàn tất' }, new Date('2026-11-10T10:00')),
    false,
  );
});
test('CSV vô hiệu hóa công thức và escape dấu ngoặc kép', () => {
  assert.equal(csvCell('=SUM(A1)'), '"\'=SUM(A1)"');
  assert.equal(csvCell('A "B"'), '"A ""B"""');
});

test('nâng cấp danh mục cũ giữ dữ liệu và trạng thái đã lưu', () => {
  const db = structuredClone(seed);
  db.categories = [{ id: 'OLD-1', name: 'Loại cũ', detail: 'Thông tin cũ' }];
  db.suppliers = [
    { id: 'OLD-2', name: 'Đối tác cũ', detail: 'Liên hệ cũ', active: false },
  ];
  const next = upgradeCatalogs(db);
  assert.equal(next.categories[0].code, 'OLD-1');
  assert.equal(next.categories[0].active, true);
  assert.equal(next.suppliers[0].detail, 'Liên hệ cũ');
  assert.equal(next.suppliers[0].active, false);
  assert.equal(next.suppliers[0].phone, undefined);
  assert.equal(db.categories[0].code, undefined);
});
test('đổi tên loại cập nhật tài sản cùng lần lưu và giữ số lượng liên kết', () => {
  const old = seed.categories[0];
  const before = relatedAssets(seed, 'categories', old).length;
  const next = saveCatalog(
    seed,
    'categories',
    { ...old, name: 'Máy chiếu giảng dạy', code: 'MC' },
    old.id,
  );
  assert.equal(
    relatedAssets(next, 'categories', next.categories[0]).length,
    before,
  );
  assert.equal(
    next.assets.some((a) => a.category === old.name),
    false,
  );
  assert.equal(seed.assets[0].category, old.name);
});
test('danh mục chặn mã/tên trùng và thông tin liên hệ sai', () => {
  assert.throws(
    () =>
      saveCatalog(seed, 'categories', {
        id: 'L-1',
        name: 'Khác',
        detail: '',
        code: 'K',
        unit: 'Cái',
      }),
    /Mã đã tồn tại/,
  );
  assert.throws(
    () =>
      saveCatalog(seed, 'categories', {
        id: 'L-9',
        name: ' máy CHIẾU ',
        detail: '',
        code: 'K',
        unit: 'Cái',
      }),
    /Tên đã tồn tại/,
  );
  assert.throws(
    () =>
      saveCatalog(seed, 'categories', {
        id: 'L-9',
        name: 'Mới',
        detail: '',
        code: 'mc',
        unit: 'Cái',
      }),
    /viết tắt đã tồn tại/,
  );
  assert.throws(
    () =>
      saveCatalog(seed, 'suppliers', {
        id: 'N-3',
        name: 'Mới',
        detail: '',
        email: 'khong-hop-le',
      }),
    /Email/,
  );
  assert.throws(
    () =>
      saveCatalog(seed, 'suppliers', {
        id: 'N-3',
        name: 'Mới',
        detail: '',
        phone: '123',
      }),
    /điện thoại/,
  );
  assert.throws(
    () =>
      saveCatalog(seed, 'suppliers', {
        id: 'N-3',
        name: 'Mới',
        detail: '',
        website: 'javascript:alert(1)',
      }),
    /Website/,
  );
  assert.throws(
    () =>
      saveCatalog(seed, 'categories', {
        id: 'L-9',
        name: 'Mới',
        detail: '',
        code: 'K',
        unit: 'Cái',
        warrantyMonths: 1.5,
      }),
    /số nguyên/,
  );
});
test('ngừng hợp tác không làm mất hồ sơ và liên kết tài sản', () => {
  const old = seed.suppliers[0];
  const next = saveCatalog(
    seed,
    'suppliers',
    { ...old, active: false },
    old.id,
  );
  assert.equal(next.suppliers[0].active, false);
  assert.deepEqual(next.assets, seed.assets);
  assert.equal(
    relatedAssets(next, 'suppliers', next.suppliers[0]).length,
    relatedAssets(seed, 'suppliers', old).length,
  );
});

test('liên hệ chỉ dùng URL an toàn và thiếu thông tin được tính từ hồ sơ thật', () => {
  assert.equal(contactHref('website', 'javascript:alert(1)'), undefined);
  assert.equal(contactHref('website', 'data:text/html,test'), undefined);
  assert.equal(
    contactHref('email', 'test@example.com'),
    'mailto:test@example.com',
  );
  assert.equal(contactHref('phone', '0901 234 567'), 'tel:0901234567');
  assert.equal(contactHref('phone', 'javascript:0901234567'), undefined);
  assert.equal(
    missingCatalogInfo('suppliers', { id: 'S', name: 'S', detail: '' }).length,
    3,
  );
  assert.equal(
    missingCatalogInfo('suppliers', {
      id: 'S',
      name: 'S',
      detail: '',
      contactName: 'Mai',
      email: 'mai@example.com',
      address: 'Địa chỉ',
    }).length,
    0,
  );
});

test('thời gian hồ sơ mới được ghi khi lưu, không suy đoán ngày tạo hồ sơ cũ', () => {
  const old = seed.categories[0];
  const db = saveCatalog(
    seed,
    'categories',
    { ...old, detail: 'Mô tả cập nhật' },
    old.id,
  );
  assert.equal(db.categories[0].createdAt, undefined);
  assert.ok(db.categories[0].updatedAt);
  const created = saveCatalog(db, 'categories', {
    id: 'L-90',
    name: 'Loại kiểm thử',
    code: 'KT',
    unit: 'Cái',
    detail: '',
  });
  assert.equal(
    created.categories[0].createdAt,
    created.categories[0].updatedAt,
  );
});

test('phòng học kiểm tra sức chứa, mã trùng và giữ liên kết tài sản', () => {
  assert.throws(
    () => saveRoom(seed, { id: 'A.101', name: 'Mới', detail: '' }),
    /tồn tại/,
  );
  assert.throws(
    () =>
      saveRoom(seed, { id: 'P-TEST', name: 'Mới', detail: '', capacity: 1.5 }),
    /số nguyên/,
  );
  const next = saveRoom(
    seed,
    { ...seed.rooms[0], name: 'Giảng đường đổi tên', roomStatus: 'Bảo trì' },
    'A.101',
  );
  assert.deepEqual(next.assets, seed.assets);
  assert.equal(next.rooms[0].name, 'Giảng đường đổi tên');
});
test('nhân sự không tự khóa, giữ quản trị viên cuối và không sửa lịch sử người mượn', () => {
  assert.throws(
    () =>
      savePerson(seed, { ...seed.people[0], enabled: false }, 'ND-01', 'ND-01'),
    /tài khoản đang sử dụng/,
  );
  assert.throws(
    () =>
      savePerson(
        seed,
        { ...seed.people[0], role: 'lecturer' },
        'ND-02',
        'ND-01',
      ),
    /quản trị viên/,
  );
  const next = savePerson(
    seed,
    { ...seed.people[2], name: 'Tên mới' },
    'ND-01',
    'ND-03',
  );
  assert.equal(next.people[2].name, 'Tên mới');
  assert.equal(next.loans[0].borrower, 'Trần Minh Anh');
});
test('báo cáo phân biệt ngày nhận, bàn giao và trả cuối; kiểm tra khoảng ngày', () => {
  const filters = {
    room: '',
    category: '',
    from: '2026-11-08',
    to: '2026-11-10',
    basis: 'planned' as const,
  };
  assert.equal(filterReportLoans(seed, filters).length, 2);
  assert.equal(
    filterReportLoans(seed, { ...filters, basis: 'returned' }).length,
    0,
  );
  assert.equal(
    filterReportLoans(seed, {
      ...filters,
      from: '2026-11-07',
      basis: 'returned',
    }).length,
    1,
  );
  assert.throws(
    () => filterReportLoans(seed, { ...filters, from: '2026-11-12' }),
    /Ngày bắt đầu/,
  );
  assert.equal(
    filterReportLoans(seed, { ...filters, basis: 'handover' }).some(
      (l) => l.status === 'Chờ duyệt',
    ),
    false,
  );
});
