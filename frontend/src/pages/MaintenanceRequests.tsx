import { useState } from 'react';
import type { Database, Maintenance } from '../domain/domain';
import {
  repairStatus,
  repairMode,
  requestMaintenance,
} from '../domain/maintenance-domain';
import { Dialog, Empty, Field, Header, Stats } from '../components/UI';
export default function MaintenanceRequests({
  db,
  actorId,
  commit,
}: {
  db: Database;
  actorId: string;
  commit: (db: Database, message: string) => Promise<boolean>;
}) {
  const [creating, setCreating] = useState(() =>
      new URLSearchParams(location.hash.split('?')[1]).has('asset'),
    ),
    [error, setError] = useState(''),
    [q, setQ] = useState(''),
    [status, setStatus] = useState(''),
    [view, setView] = useState<string | null>(() =>
      new URLSearchParams(location.hash.split('?')[1]).get('view'),
    );
  const own = (db.maintenance || []).filter((m) => m.requesterId === actorId);
  const name = (id: string) => db.assets.find((a) => a.id === id)?.name || id;
  const rows = own.filter(
    (m) =>
      (!status || m.status === status) &&
      [m.id, m.title, m.assetId, name(m.assetId)]
        .join(' ')
        .toLocaleLowerCase('vi')
        .includes(q.toLocaleLowerCase('vi')),
  );
  const selected = own.find((m) => m.id === view);
  const selectedAsset =
    new URLSearchParams(location.hash.split('?')[1]).get('asset') || '';
  return (
    <>
      <Header
        title="Yêu cầu bảo trì / sửa chữa"
        description="Báo sự cố thiết bị và theo dõi tiến độ các yêu cầu bạn đã gửi."
        actions={
          <button
            className="button"
            onClick={() => {
              setCreating(true);
              setError('');
            }}
          >
            Gửi yêu cầu bảo trì
          </button>
        }
      />
      <Stats
        items={[
          {
            label: 'Chờ tiếp nhận',
            value: own.filter((m) => m.status === 'Chờ tiếp nhận').length,
            note: 'Chờ nhân viên phân công xử lý',
          },
          {
            label: 'Đã tiếp nhận',
            value: own.filter((m) =>
              ['Đã lên lịch', 'Đang xử lý'].includes(m.status),
            ).length,
            note: 'Đã lên lịch hoặc đang sửa chữa',
          },
          {
            label: 'Đã hoàn tất',
            value: own.filter((m) => m.status === 'Hoàn tất').length,
            note: 'Có kết quả nghiệm thu',
          },
        ]}
      />
      <section className="card">
        <div className="card-title">
          <h2>Phiếu của tôi</h2>
        </div>
        <div className="filters">
          <label className="search">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Tìm yêu cầu bảo trì"
              placeholder="Mã phiếu, thiết bị, nội dung…"
            />
          </label>
          <select
            aria-label="Trạng thái yêu cầu bảo trì"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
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
          <Empty text="Chưa có yêu cầu bảo trì phù hợp." />
        ) : (
          <div className="table-wrap">
            <table className="responsive-table maintenance-table">
              <thead>
                <tr>
                  {[
                    'Phiếu / Nội dung',
                    'Thiết bị',
                    'Ngày đề xuất / lịch xử lý',
                    'Trạng thái',
                    'Thao tác',
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td data-label="Phiếu / Nội dung">
                      <strong>{m.id}</strong>
                      <p>{m.title}</p>
                      <small>{m.type}</small>
                    </td>
                    <td data-label="Thiết bị">
                      <a href={'#/assets/' + m.assetId} className="text-link">
                        {name(m.assetId)}
                      </a>
                      <p>{m.assetId}</p>
                    </td>
                    <td data-label="Ngày đề xuất / lịch xử lý">
                      {m.plannedDate.split('-').reverse().join('/')}
                    </td>
                    <td data-label="Trạng thái">
                      <span
                        className={
                          'badge ' +
                          (m.status === 'Hoàn tất'
                            ? 'green'
                            : m.status === 'Đã hủy'
                              ? 'gray'
                              : 'blue')
                        }
                      >
                        {repairStatus(m)}
                      </span>
                    </td>
                    <td data-label="Thao tác">
                      <button
                        className="text-link"
                        onClick={() => setView(m.id)}
                      >
                        Xem yêu cầu
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="section-note">
        Nhân viên thiết bị sẽ tiếp nhận và lên lịch xử lý. Gửi yêu cầu chưa tự
        thay đổi tình trạng hoặc giữ thiết bị.
      </p>
      {creating && (
        <Dialog
          title="Gửi yêu cầu bảo trì / sửa chữa"
          close={() => setCreating(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                const next = requestMaintenance(
                  db,
                  {
                    assetId: String(f.get('assetId')),
                    title: String(f.get('title')),
                    type: String(f.get('type')) as Maintenance['type'],
                    plannedDate: String(f.get('plannedDate')),
                    notes: String(f.get('notes')),
                  },
                  actorId,
                );
                if (await commit(next, 'Đã gửi yêu cầu bảo trì.')) {
                  setCreating(false);
                  location.hash = '/maintenance';
                }
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <div className="form-grid">
              <Field label="Thiết bị *">
                <select name="assetId" defaultValue={selectedAsset} required>
                  <option value="">Chọn thiết bị</option>
                  {db.assets
                    .filter((a) => a.active)
                    .map((a) => (
                      <option value={a.id} key={a.id}>
                        {a.id} · {a.name}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Loại yêu cầu">
                <select name="type">
                  <option>Sửa chữa</option>
                  <option>Bảo dưỡng</option>
                </select>
              </Field>
              <Field label="Nội dung / sự cố *">
                <input name="title" required maxLength={200} />
              </Field>
              <Field label="Ngày đề xuất *">
                <input type="date" name="plannedDate" required />
              </Field>
              <Field label="Mô tả chi tiết">
                <textarea name="notes" rows={4} />
              </Field>
            </div>
            <p className="form-hint">
              Người gửi được ghi nhận theo tài khoản đăng nhập. Nhân viên thiết
              bị quyết định lịch thực hiện, người phụ trách và đơn vị sửa chữa.
            </p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="form-actions">
              <button type="submit" className="button">
                Gửi yêu cầu
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {selected && (
        <Dialog title={'Yêu cầu · ' + selected.id} close={() => setView(null)}>
          <div className="padded">
            <dl>
              {[
                ['Thiết bị', name(selected.assetId)],
                ['Nội dung', selected.title],
                ['Mô tả', selected.notes || 'Không có'],
                ['Trạng thái', repairStatus(selected)],
                [
                  'Hướng xử lý',
                  selected.status === 'Chờ tiếp nhận'
                    ? 'Chờ tiếp nhận'
                    : repairMode(selected) === 'internal'
                      ? 'Sửa nội bộ'
                      : 'Đơn vị ngoài',
                ],
                [
                  'Đơn vị sửa chữa',
                  db.suppliers.find((s) => s.id === selected.supplierId)
                    ?.name || 'Không áp dụng',
                ],
                ['Lý do chuyển', selected.escalationReason || 'Không có'],
                [
                  'Dự kiến nhận lại',
                  selected.expectedReturnDate || 'Chưa ghi nhận',
                ],
                ['Ngày đề xuất / lịch xử lý', selected.plannedDate],
                [
                  'Phụ trách',
                  db.people.find((p) => p.id === selected.assigneeId)?.name ||
                    'Chờ phân công',
                ],
                ['Kết quả', selected.result || 'Chưa nghiệm thu'],
                ['Tình trạng sau', selected.outcome || 'Chưa ghi nhận'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Dialog>
      )}
    </>
  );
}
