import { useState } from 'react';
import { Download, Plus, Wrench } from 'lucide-react';
import type {
  Database,
  Maintenance as Record,
  Role,
  Condition,
} from '../domain/domain';
import { csvCell } from '../domain/domain';
import {
  acceptMaintenance,
  escalateMaintenance,
  mayOperate,
  openMaintenance,
  planMaintenance,
  reassignMaintenance,
  repairMode,
  repairStatus,
  updateMaintenance,
} from '../domain/maintenance-domain';
import type { Assignment, RepairMode } from '../domain/maintenance-domain';
import { Header, Stats, Field, Dialog, Empty } from '../components/UI';
import { downloadCsv } from '../utils/downloadCsv';
const money = (n: number) => n.toLocaleString('vi-VN') + ' đ';
const date = (s?: string) =>
  s ? new Date(s).toLocaleString('vi-VN') : 'Chưa ghi nhận';
function Status({ record }: { record: Record }) {
  return (
    <span
      className={
        'badge ' +
        (record.status === 'Hoàn tất'
          ? 'green'
          : record.status === 'Đã hủy'
            ? 'gray'
            : record.status === 'Đang xử lý'
              ? 'blue'
              : 'amber')
      }
    >
      {repairStatus(record)}
    </span>
  );
}
function AssignmentFields({
  db,
  role,
  actorId,
  record,
}: {
  db: Database;
  role: Role;
  actorId: string;
  record?: Record;
}) {
  const [mode, setMode] = useState<RepairMode>(
    record && record.status !== 'Chờ tiếp nhận'
      ? repairMode(record)
      : 'internal',
  );
  return (
    <>
      <Field label="Hướng xử lý">
        <select
          name="mode"
          value={mode}
          onChange={(e) => setMode(e.target.value as RepairMode)}
        >
          <option value="internal">Nhân viên sửa nội bộ</option>
          <option value="external">Gửi đơn vị sửa chữa</option>
        </select>
      </Field>
      <Field label="Ngày dự kiến *">
        <input
          name="plannedDate"
          type="date"
          required
          defaultValue={record?.plannedDate}
        />
      </Field>
      {role === 'staff' ? (
        <Field label="Nhân viên phụ trách">
          <input
            readOnly
            value={db.people.find((p) => p.id === actorId)?.name || actorId}
          />
          <input type="hidden" name="assigneeId" value={actorId} />
        </Field>
      ) : (
        <Field
          label={
            mode === 'internal'
              ? 'Nhân viên sửa chữa *'
              : 'Nhân viên theo dõi *'
          }
        >
          <select
            name="assigneeId"
            required
            defaultValue={record?.assigneeId || ''}
            key={mode}
          >
            <option value="">Chọn người phụ trách</option>
            {db.people
              .filter(
                (p) =>
                  p.enabled &&
                  (p.role === 'staff' ||
                    (mode === 'external' && p.id === actorId)),
              )
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.role === 'admin' ? ' · Theo dõi đơn vị' : ''}
                </option>
              ))}
          </select>
        </Field>
      )}
      {mode === 'external' ? (
        <>
          <Field label="Đơn vị sửa chữa *">
            <select
              name="supplierId"
              required
              defaultValue={record?.supplierId || ''}
            >
              <option value="">Chọn đơn vị sửa chữa</option>
              {db.suppliers
                .filter((s) => s.active !== false)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Ngày dự kiến nhận lại *">
            <input
              type="date"
              name="expectedReturnDate"
              required
              defaultValue={record?.expectedReturnDate}
            />
          </Field>
        </>
      ) : (
        <input type="hidden" name="supplierId" value="" />
      )}
    </>
  );
}
function assignment(f: FormData): Assignment {
  return {
    mode: String(f.get('mode')) as RepairMode,
    plannedDate: String(f.get('plannedDate')),
    assigneeId: String(f.get('assigneeId')),
    supplierId: String(f.get('supplierId') || ''),
    expectedReturnDate: f.get('expectedReturnDate')
      ? String(f.get('expectedReturnDate'))
      : undefined,
  };
}
export default function Maintenance({
  db,
  role,
  actorId,
  commit,
}: {
  db: Database;
  role: Role;
  actorId: string;
  commit: (db: Database, message: string) => Promise<boolean>;
}) {
  const query = new URLSearchParams(location.hash.split('?')[1]);
  const [dialog, setDialog] = useState<{
    kind: 'create' | 'accept' | 'reassign' | 'complete' | 'transfer';
    id?: string;
  } | null>(() => (query.has('asset') ? { kind: 'create' } : null));
  const [view, setView] = useState<string | null>(() => query.get('view')),
    [error, setError] = useState(''),
    [q, setQ] = useState(''),
    [status, setStatus] = useState(''),
    [page, setPage] = useState(1);
  const records = db.maintenance || [],
    target = records.find((m) => m.id === dialog?.id),
    detail = records.find((m) => m.id === view);
  const assetName = (id: string) =>
    db.assets.find((a) => a.id === id)?.name || id;
  const personName = (id?: string) =>
    db.people.find((p) => p.id === id)?.name || id || 'Chờ phân công';
  const unitName = (id: string) =>
    db.suppliers.find((s) => s.id === id)?.name || id || 'Chưa chọn đơn vị';
  const rows = records.filter(
    (m) =>
      (!status || m.status === status) &&
      [m.id, m.title, m.assetId, assetName(m.assetId), unitName(m.supplierId)]
        .join(' ')
        .toLocaleLowerCase('vi')
        .includes(q.toLocaleLowerCase('vi')),
  );
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / 8))),
    visible = rows.slice((current - 1) * 8, current * 8);
  const needs = db.assets.filter(
    (a) =>
      a.active &&
      a.condition !== 'Tốt' &&
      !records.some((m) => m.assetId === a.id && openMaintenance(m)),
  );
  const open = (kind: NonNullable<typeof dialog>['kind'], id?: string) => {
    setDialog({ kind, id });
    setError('');
  };
  async function save(next: Database, message: string) {
    if (await commit(next, message)) {
      setDialog(null);
      setError('');
      if (query.has('asset')) location.hash = '/maintenance';
    }
  }
  async function act(m: Record, action: 'receive' | 'start' | 'cancel') {
    try {
      if (action === 'cancel' && !confirm('Hủy lịch này và giữ lại hồ sơ?'))
        return;
      await save(
        updateMaintenance(db, m.id, action, role, actorId),
        'Đã cập nhật phiếu ' + m.id,
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function exportRows() {
    downloadCsv(
      'bao-tri-thiet-bi.csv',
      [
        [
          'Phiếu',
          'Thiết bị',
          'Nội dung',
          'Hướng xử lý',
          'Trạng thái',
          'Người gửi',
          'Người phụ trách',
          'Đơn vị',
          'Ngày dự kiến',
          'Đã nhận phiếu',
          'Bắt đầu sửa',
          'Gửi đơn vị',
          'Dự kiến nhận lại',
          'Lý do chuyển',
          'Chi phí VND',
          'Kết quả',
        ],
        ...rows.map((m) => [
          m.id,
          m.assetId,
          m.title,
          repairMode(m) === 'internal' ? 'Nội bộ' : 'Đơn vị ngoài',
          repairStatus(m),
          personName(m.requesterId),
          personName(m.assigneeId),
          m.supplierId ? unitName(m.supplierId) : '',
          m.plannedDate,
          m.acceptedAt || '',
          m.startedAt || '',
          m.sentAt || '',
          m.expectedReturnDate || '',
          m.escalationReason || '',
          m.cost ?? '',
          m.result || '',
        ]),
      ],
      csvCell,
    );
  }
  return (
    <>
      <Header
        title="Bảo trì thiết bị"
        eyebrow="VẬN HÀNH / BẢO DƯỠNG & SỬA CHỮA"
        description="Giao nhân viên sửa nội bộ hoặc gửi đơn vị ngoài. Theo dõi tiếp nhận, chuyển xử lý và kết quả trên cùng một phiếu."
        actions={
          <>
            <button className="button secondary" onClick={exportRows}>
              <Download size={16} /> Xuất CSV
            </button>
            <button className="button" onClick={() => open('create')}>
              <Plus size={17} /> Lập phiếu bảo trì
            </button>
          </>
        }
      />
      <Stats
        items={[
          {
            label: 'Chờ tiếp nhận',
            value: records.filter(
              (m) =>
                m.status === 'Chờ tiếp nhận' ||
                (m.status === 'Đã lên lịch' && !m.acceptedAt),
            ).length,
            note: 'Yêu cầu mới và công việc chưa nhận',
          },
          {
            label: 'Đang sửa nội bộ',
            value: records.filter(
              (m) => m.status === 'Đang xử lý' && repairMode(m) === 'internal',
            ).length,
            note: 'Nhân viên đang thực hiện',
          },
          {
            label: 'Đang ở đơn vị',
            value: records.filter(
              (m) => m.status === 'Đang xử lý' && repairMode(m) === 'external',
            ).length,
            note: 'Theo dõi ngày dự kiến nhận lại',
          },
          {
            label: 'Đã hoàn tất',
            value: records.filter((m) => m.status === 'Hoàn tất').length,
            note: 'Lưu kết quả và chi phí thực tế',
          },
        ]}
      />
      {error && !dialog && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!!records.some((m) => m.status === 'Chờ tiếp nhận') && (
        <section className="card padded" style={{ marginBottom: 22 }}>
          <h2>Yêu cầu giảng viên chờ tiếp nhận</h2>
          {records
            .filter((m) => m.status === 'Chờ tiếp nhận')
            .map((m) => (
              <div className="history-row" key={m.id}>
                <div>
                  <strong>
                    {m.id} · {m.title}
                  </strong>
                  <p>
                    {m.assetId} · Người gửi: {personName(m.requesterId)}
                  </p>
                </div>
                <button
                  className="button secondary"
                  onClick={() => open('accept', m.id)}
                >
                  Tiếp nhận {m.id}
                </button>
              </div>
            ))}
        </section>
      )}
      {!!needs.length && (
        <section className="card padded" style={{ marginBottom: 22 }}>
          <h2>
            <Wrench size={18} /> Thiết bị cần tiếp nhận
          </h2>
          <p className="section-note">
            Thiết bị hỏng hoặc bảo trì chưa có phiếu đang mở.
          </p>
          <div className="maintenance-needs">
            {needs.map((a) => (
              <button
                className="button secondary"
                key={a.id}
                onClick={() => {
                  location.hash =
                    '/maintenance?asset=' + encodeURIComponent(a.id);
                  open('create');
                }}
              >
                {a.id} · {a.name}
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="card">
        <div className="table-toolbar">
          <div>
            <h2>Sổ bảo trì</h2>
            <p>
              {rows.length} phiếu · Chi phí nghiệm thu theo bộ lọc:{' '}
              {money(rows.reduce((n, m) => n + (m.cost || 0), 0))}
            </p>
          </div>
        </div>
        <div className="filters">
          <label className="search">
            <input
              aria-label="Tìm phiếu bảo trì"
              placeholder="Mã phiếu, thiết bị, đơn vị…"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <select
            aria-label="Trạng thái bảo trì"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            {[
              'Chờ tiếp nhận',
              'Đã lên lịch',
              'Đang xử lý',
              'Hoàn tất',
              'Đã hủy',
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        {!rows.length ? (
          <Empty text="Chưa có phiếu bảo trì phù hợp." />
        ) : (
          <div className="table-wrap">
            <table className="maintenance-table responsive-table">
              <thead>
                <tr>
                  {[
                    'Phiếu / Nội dung',
                    'Thiết bị',
                    'Lịch xử lý',
                    'Đơn vị / Phụ trách',
                    'Trạng thái',
                    'Thao tác',
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((m) => (
                  <tr key={m.id}>
                    <td data-label="Phiếu / Nội dung">
                      <button
                        className="table-link"
                        onClick={() => setView(m.id)}
                      >
                        {m.id}
                      </button>
                      <p>{m.title}</p>
                      <small>{m.type}</small>
                    </td>
                    <td data-label="Thiết bị">
                      <a className="record-link" href={'#/assets/' + m.assetId}>
                        {assetName(m.assetId)}
                        <small>{m.assetId}</small>
                      </a>
                    </td>
                    <td data-label="Lịch xử lý">
                      {m.plannedDate}
                      <p>
                        {m.expectedReturnDate &&
                          'Nhận lại: ' + m.expectedReturnDate}
                      </p>
                      {m.status === 'Đang xử lý' &&
                        m.expectedReturnDate &&
                        m.expectedReturnDate <
                          new Date().toLocaleDateString('en-CA') && (
                          <span className="badge red">Quá hạn nhận lại</span>
                        )}
                    </td>
                    <td data-label="Đơn vị / Phụ trách">
                      <strong>
                        {m.status === 'Chờ tiếp nhận'
                          ? 'Chờ chọn hướng xử lý'
                          : repairMode(m) === 'internal'
                            ? 'Sửa nội bộ'
                            : unitName(m.supplierId)}
                      </strong>
                      <p>{personName(m.assigneeId)}</p>
                    </td>
                    <td data-label="Trạng thái">
                      <Status record={m} />
                    </td>
                    <td data-label="Thao tác">
                      <div className="maintenance-actions">
                        <button
                          className="text-link"
                          onClick={() => setView(m.id)}
                        >
                          Xem hồ sơ
                        </button>
                        {role === 'admin' &&
                          ['Đã lên lịch', 'Đang xử lý'].includes(m.status) && (
                            <button
                              className="text-link"
                              onClick={() => open('reassign', m.id)}
                            >
                              Phân công lại
                            </button>
                          )}
                        {mayOperate(m, role, actorId) &&
                          m.status === 'Đã lên lịch' &&
                          (!m.acceptedAt ? (
                            <button
                              className="text-link"
                              onClick={() => act(m, 'receive')}
                            >
                              Nhận phiếu
                            </button>
                          ) : (
                            <button
                              className="text-link"
                              onClick={() => act(m, 'start')}
                            >
                              {repairMode(m) === 'internal'
                                ? 'Bắt đầu sửa nội bộ'
                                : 'Gửi đơn vị sửa chữa'}
                            </button>
                          ))}
                        {mayOperate(m, role, actorId) &&
                          m.status === 'Đang xử lý' && (
                            <button
                              className="text-link"
                              onClick={() => open('complete', m.id)}
                            >
                              {repairMode(m) === 'internal'
                                ? 'Hoàn tất sửa nội bộ'
                                : 'Nhận lại & nghiệm thu'}
                            </button>
                          )}
                        {role === 'staff' &&
                          mayOperate(m, role, actorId) &&
                          repairMode(m) === 'internal' &&
                          m.acceptedAt &&
                          ['Đã lên lịch', 'Đang xử lý'].includes(m.status) && (
                            <button
                              className="text-link"
                              onClick={() => open('transfer', m.id)}
                            >
                              Chuyển đơn vị sửa chữa
                            </button>
                          )}
                        {m.status === 'Đã lên lịch' &&
                          (role === 'admin' || m.assigneeId === actorId) && (
                            <button
                              className="text-link"
                              onClick={() => act(m, 'cancel')}
                            >
                              Hủy lịch
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!!rows.length && (
          <div className="table-bottom">
            <span>
              Trang {current} / {Math.max(1, Math.ceil(rows.length / 8))}
            </span>
            <div className="pagination">
              <button
                disabled={current === 1}
                aria-label="Trang bảo trì trước"
                onClick={() => setPage(current - 1)}
              >
                ‹
              </button>
              <button
                disabled={current * 8 >= rows.length}
                aria-label="Trang bảo trì sau"
                onClick={() => setPage(current + 1)}
              >
                ›
              </button>
            </div>
          </div>
        )}
      </section>
      <p className="section-note">
        Sửa nội bộ không cần chọn đơn vị. Khi chuyển ra ngoài phải ghi lý do và
        hạn nhận lại; lịch sử sửa nội bộ được giữ nguyên. Thiết bị đang sửa
        không được cho mượn.
      </p>
      {dialog && (
        <Dialog
          title={
            dialog.kind === 'create'
              ? 'Lập phiếu bảo trì'
              : (dialog.kind === 'accept'
                  ? 'Tiếp nhận'
                  : dialog.kind === 'reassign'
                    ? 'Phân công lại'
                    : dialog.kind === 'transfer'
                      ? 'Chuyển đơn vị sửa chữa'
                      : 'Ghi nhận kết quả') +
                ' · ' +
                target?.id
          }
          close={() => setDialog(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                if (dialog.kind === 'create')
                  await save(
                    planMaintenance(
                      db,
                      {
                        ...assignment(f),
                        assetId: String(f.get('assetId')),
                        title: String(f.get('title')),
                        type: String(f.get('type')) as Record['type'],
                        notes: String(f.get('notes')),
                      },
                      role,
                      actorId,
                    ),
                    'Đã lập phiếu bảo trì.',
                  );
                else if (target && dialog.kind === 'accept')
                  await save(
                    acceptMaintenance(
                      db,
                      target.id,
                      assignment(f),
                      role,
                      actorId,
                    ),
                    'Đã tiếp nhận yêu cầu.',
                  );
                else if (target && dialog.kind === 'reassign')
                  await save(
                    reassignMaintenance(
                      db,
                      target.id,
                      String(f.get('assigneeId')),
                      role,
                      actorId,
                      repairMode(target) === 'external'
                        ? String(f.get('supplierId'))
                        : '',
                    ),
                    'Đã cập nhật phân công.',
                  );
                else if (target && dialog.kind === 'transfer')
                  await save(
                    escalateMaintenance(
                      db,
                      target.id,
                      {
                        supplierId: String(f.get('supplierId')),
                        reason: String(f.get('reason')),
                        expectedReturnDate: String(f.get('expectedReturnDate')),
                      },
                      role,
                      actorId,
                    ),
                    'Đã chuyển phiếu và ghi nhận gửi đơn vị.',
                  );
                else if (target && dialog.kind === 'complete')
                  await save(
                    updateMaintenance(
                      db,
                      target.id,
                      'complete',
                      role,
                      actorId,
                      {
                        cost: Number(f.get('cost')),
                        result: String(f.get('result')),
                        outcome: String(f.get('outcome')) as Condition,
                      },
                    ),
                    'Đã ghi nhận kết quả bảo trì.',
                  );
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <div className="form-grid">
              {dialog.kind === 'create' && (
                <>
                  <Field label="Thiết bị *">
                    <select
                      name="assetId"
                      required
                      defaultValue={query.get('asset') || ''}
                    >
                      <option value="">Chọn tài sản</option>
                      {db.assets
                        .filter(
                          (a) =>
                            a.active &&
                            !records.some(
                              (m) => m.assetId === a.id && openMaintenance(m),
                            ),
                        )
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.id} · {a.name}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Field label="Loại công việc">
                    <select name="type">
                      <option>Bảo dưỡng</option>
                      <option>Sửa chữa</option>
                    </select>
                  </Field>
                  <Field label="Nội dung công việc *">
                    <input name="title" required maxLength={200} />
                  </Field>
                  <Field label="Mô tả / ghi chú">
                    <textarea name="notes" rows={3} />
                  </Field>
                </>
              )}
              {(dialog.kind === 'create' || dialog.kind === 'accept') && (
                <AssignmentFields
                  db={db}
                  role={role}
                  actorId={actorId}
                  record={target}
                />
              )}
              {dialog.kind === 'reassign' && target && (
                <>
                  <Field label="Người phụ trách mới *">
                    <select
                      name="assigneeId"
                      required
                      defaultValue={target.assigneeId}
                    >
                      <option value="">Chọn người phụ trách</option>
                      {db.people
                        .filter(
                          (p) =>
                            p.enabled &&
                            (p.role === 'staff' ||
                              (repairMode(target) === 'external' &&
                                p.id === actorId)),
                        )
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </Field>
                  {repairMode(target) === 'external' && (
                    <Field label="Đơn vị sửa chữa *">
                      <select
                        name="supplierId"
                        required
                        defaultValue={target.supplierId}
                      >
                        <option value="">Chọn đơn vị</option>
                        {db.suppliers
                          .filter(
                            (s) =>
                              s.active !== false || s.id === target.supplierId,
                          )
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                  )}
                </>
              )}
              {dialog.kind === 'transfer' && (
                <>
                  <Field label="Lý do chuyển đơn vị *">
                    <textarea
                      name="reason"
                      required
                      rows={3}
                      placeholder="Đã kiểm tra gì? Vì sao không thể sửa nội bộ?"
                    />
                  </Field>
                  <Field label="Đơn vị sửa chữa *">
                    <select name="supplierId" required>
                      <option value="">Chọn đơn vị</option>
                      {db.suppliers
                        .filter((s) => s.active !== false)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                  </Field>
                  <Field label="Ngày dự kiến nhận lại *">
                    <input type="date" name="expectedReturnDate" required />
                  </Field>
                </>
              )}
              {dialog.kind === 'complete' && (
                <>
                  <Field label="Chi phí thực tế (VND) *">
                    <input
                      name="cost"
                      type="number"
                      min="0"
                      max="1000000000000"
                      step="1"
                      required
                      defaultValue="0"
                    />
                  </Field>
                  <Field label="Tình trạng sau nghiệm thu">
                    <select name="outcome">
                      <option>Tốt</option>
                      <option>Hỏng</option>
                    </select>
                  </Field>
                  <Field label="Kết quả nghiệm thu *">
                    <textarea name="result" rows={4} required />
                  </Field>
                </>
              )}
            </div>
            {dialog.kind === 'transfer' && (
              <p className="form-hint">
                Chuyển tiếp cùng phiếu, giữ nguyên lịch sử nội bộ. Thao tác này
                ghi nhận bàn giao; không tự gửi email đến đối tác.
              </p>
            )}
            {dialog.kind === 'accept' && (
              <p className="form-hint">
                {target?.title} · {target?.notes}
              </p>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="form-actions">
              <button className="button" type="submit">
                {dialog.kind === 'create'
                  ? 'Lưu phiếu bảo trì'
                  : dialog.kind === 'accept'
                    ? 'Xác nhận tiếp nhận'
                    : dialog.kind === 'reassign'
                      ? 'Xác nhận phân công'
                      : dialog.kind === 'transfer'
                        ? 'Xác nhận chuyển đơn vị'
                        : 'Xác nhận nghiệm thu'}
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {detail && (
        <Dialog title={'Hồ sơ · ' + detail.id} close={() => setView(null)}>
          <div className="padded">
            <Status record={detail} />
            <dl>
              {[
                [
                  'Thiết bị',
                  `${detail.assetId} · ${assetName(detail.assetId)}`,
                ],
                ['Nội dung', detail.title],
                ['Người gửi', personName(detail.requesterId)],
                ['Người phụ trách', personName(detail.assigneeId)],
                [
                  'Hướng xử lý',
                  repairMode(detail) === 'internal' ? 'Nội bộ' : 'Đơn vị ngoài',
                ],
                [
                  'Đơn vị',
                  detail.supplierId
                    ? unitName(detail.supplierId)
                    : 'Không áp dụng',
                ],
                ['Dự kiến', detail.plannedDate],
                ['Đã nhận phiếu', date(detail.acceptedAt)],
                ['Bắt đầu', date(detail.startedAt)],
                ['Gửi đơn vị', date(detail.sentAt)],
                [
                  'Dự kiến nhận lại',
                  detail.expectedReturnDate || 'Chưa ghi nhận',
                ],
                ['Lý do chuyển', detail.escalationReason || 'Không có'],
                ['Hoàn tất', date(detail.completedAt)],
                [
                  'Chi phí',
                  detail.cost === undefined
                    ? 'Chưa ghi nhận'
                    : money(detail.cost),
                ],
                ['Kết quả', detail.result || 'Chưa ghi nhận'],
                ['Tình trạng sau', detail.outcome || 'Chưa ghi nhận'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <h3>Lịch sử xử lý</h3>
            {!detail.history?.length ? (
              <p className="section-note">Hồ sơ cũ chưa có nhật ký chi tiết.</p>
            ) : (
              <ol className="maintenance-timeline">
                {detail.history.map((h, i) => (
                  <li key={i}>
                    <strong>{h.action}</strong>
                    <small>
                      {date(h.at)} · {personName(h.actorId)}
                    </small>
                    <p>{h.detail}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
