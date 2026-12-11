import { useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  List,
  Monitor,
  Plus,
  Search,
} from 'lucide-react';
import type { Asset, Database } from '../domain/domain';
import { assetState, available, availableQuantity } from '../domain/domain';
import { Empty, Header, Stats, Status } from '../components/UI';
const norm = (s: string) =>
  s
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
export default function AssetList({
  db,
  manage,
  edit,
  exportRows,
}: {
  db: Database;
  manage: boolean;
  edit: (a: Asset | 'new') => void;
  exportRows: (rows: Asset[]) => void;
}) {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const [q, setQ] = useState(params.get('q') || '');
  const [room, setRoom] = useState(params.get('room') || '');
  const [category, setCategory] = useState(params.get('category') || '');
  const [supplier, setSupplier] = useState('');
  const [status, setStatus] = useState(
    params.get('state') === 'repair'
      ? 'Cần kiểm tra'
      : params.get('state') === 'ready'
        ? 'Sẵn sàng'
        : params.get('state') === 'busy'
          ? 'Đang mượn'
          : '',
  );
  const [sort, setSort] = useState('id');
  const [view, setView] = useState('table');
  const [page, setPage] = useState(1);
  const rows = db.assets
    .filter(
      (a) =>
        norm([a.id, a.name, a.serial, a.category, a.room].join(' ')).includes(
          norm(q),
        ) &&
        (!room || a.room === room) &&
        (!category || a.category === category) &&
        (!supplier || a.supplier === supplier) &&
        (!status ||
          (status === 'Cần kiểm tra'
            ? a.condition !== 'Tốt'
            : assetState(db, a) === status)),
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name, 'vi')
        : a.id.localeCompare(b.id, undefined, { numeric: true }),
    );
  const pages = Math.max(1, Math.ceil(rows.length / 8));
  const current = Math.min(page, pages);
  const visible = rows.slice((current - 1) * 8, current * 8);
  const reset = () => {
    setQ('');
    setRoom('');
    setCategory('');
    setSupplier('');
    setStatus('');
    setPage(1);
  };
  return (
    <section className="assets-page">
      <Header
        title="Quản lý thiết bị"
        eyebrow="TÀI SẢN / THIẾT BỊ GIẢNG DẠY"
        description="Tra cứu hồ sơ, kiểm tra tình trạng và theo dõi thiết bị qua từng lần sử dụng."
        actions={
          <>
            <button
              className="button secondary"
              onClick={() => exportRows(rows)}
            >
              <Download size={16} />
              Xuất CSV
            </button>
            {manage && (
              <button className="button" onClick={() => edit('new')}>
                <Plus size={17} />
                Thêm thiết bị
              </button>
            )}
          </>
        }
      />
      <Stats
        items={[
          {
            label: 'Tổng tài sản',
            value: db.assets.reduce((n, a) => n + (a.quantity ?? 1), 0),
            note: db.assets.length + ' mã thiết bị, giữ nguyên số lượng CSDL',
          },
          {
            label: 'Sẵn sàng sử dụng',
            value: db.assets.reduce(
              (n, a) => n + availableQuantity(db, a.id),
              0,
            ),
            note: 'Đã trừ thiết bị đang mượn',
          },
          {
            label: 'Đang được mượn',
            value: db.assets.filter((a) => assetState(db, a) === 'Đang mượn')
              .length,
            note: 'Từ các phiếu chưa hoàn trả',
          },
          {
            label: 'Cần kiểm tra',
            value: db.assets.filter((a) => a.condition !== 'Tốt').length,
            note: 'Hỏng hoặc đang bảo trì',
          },
        ]}
      />
      <section className="card">
        <div className="table-toolbar">
          <div>
            <h2>
              Kho tài sản <span className="count">{rows.length}</span>
            </h2>
            <p>Tìm tên, mã hoặc serial để mở đúng thiết bị</p>
          </div>
          <div className="view-options">
            <label>
              <span className="sr-only">Sắp xếp thiết bị</span>
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="id">Theo mã tài sản</option>
                <option value="name">Tên A → Z</option>
              </select>
            </label>
            <button
              aria-label="Thiết bị dạng bảng"
              aria-pressed={view === 'table'}
              onClick={() => setView('table')}
            >
              <List size={18} />
            </button>
            <button
              aria-label="Thiết bị dạng thẻ"
              aria-pressed={view === 'cards'}
              onClick={() => setView('cards')}
            >
              <LayoutGrid size={18} />
            </button>
          </div>
        </div>
        <div className="filters asset-filter-grid">
          <label className="search">
            <Search size={17} />
            <input
              aria-label="Tìm thiết bị"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Tên, mã hoặc serial…"
            />
          </label>
          <select
            aria-label="Loại thiết bị"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả loại</option>
            {db.categories.map((c) => (
              <option key={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            aria-label="Phòng học"
            value={room}
            onChange={(e) => {
              setRoom(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả phòng</option>
            {db.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Nhà cung cấp thiết bị"
            value={supplier}
            onChange={(e) => {
              setSupplier(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả nhà cung cấp</option>
            {db.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Trạng thái"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            {['Sẵn sàng', 'Đang mượn', 'Cần kiểm tra', 'Ngừng sử dụng'].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
        </div>
        {(q || room || category || supplier || status) && (
          <div className="active-filters">
            <span>{rows.length} tài sản phù hợp</span>
            <button className="text-link" onClick={reset}>
              Xóa bộ lọc
            </button>
          </div>
        )}
        {!rows.length ? (
          <Empty
            text="Không tìm thấy thiết bị phù hợp."
            action={
              <button className="button secondary" onClick={reset}>
                Đặt lại bộ lọc
              </button>
            }
          />
        ) : view === 'cards' ? (
          <div className="equipment-grid">
            {visible.map((a) => (
              <article className="equipment-card" key={a.id}>
                <div className="equipment-card-cover">
                  <Monitor size={36} />
                  <Status
                    value={assetState(db, a)}
                    good={available(db, a.id)}
                  />
                </div>
                <div className="equipment-card-body">
                  <span className="section-eyebrow">
                    {a.id} / {a.category}
                  </span>
                  <a href={'#/assets/' + a.id}>
                    <h3>{a.name}</h3>
                  </a>
                  <p>Serial: {a.serial || 'Chưa cập nhật'}</p>
                  <div className="equipment-meta">
                    <span>
                      Vị trí
                      <strong>
                        {a.room === 'KHO' ? 'Kho thiết bị' : a.room}
                      </strong>
                    </span>
                    <span>
                      Tình trạng<strong>{a.condition}</strong>
                    </span>
                  </div>
                </div>
                <a className="equipment-card-footer" href={'#/assets/' + a.id}>
                  Mở hồ sơ tài sản
                  <ArrowUpRight size={15} />
                </a>
              </article>
            ))}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="responsive-table asset-table">
              <thead>
                <tr>
                  <th>THIẾT BỊ</th>
                  <th>MÃ / SERIAL</th>
                  <th>PHÒNG / VỊ TRÍ</th>
                  <th>SỐ LƯỢNG</th>
                  <th>TÌNH TRẠNG</th>
                  <th>SỬ DỤNG</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visible.map((a) => (
                  <tr key={a.id}>
                    <td data-label="Thiết bị">
                      <a className="asset-name" href={'#/assets/' + a.id}>
                        <span className="asset-icon tone-teal">
                          <Monitor size={20} />
                        </span>
                        <span>
                          <strong>{a.name}</strong>
                          <small>{a.category}</small>
                        </span>
                      </a>
                    </td>
                    <td data-label="Mã / serial">
                      <span className="record-link">
                        {a.id}
                        <small>{a.serial || 'Chưa cập nhật serial'}</small>
                      </span>
                    </td>
                    <td data-label="Vị trí">
                      {a.room === 'KHO' ? 'Kho thiết bị' : a.room}
                    </td>
                    <td data-label="Số lượng">{a.quantity ?? 1}</td>
                    <td data-label="Tình trạng">
                      <span
                        className={
                          'condition ' +
                          (a.condition === 'Tốt' ? 'good' : 'bad')
                        }
                      >
                        <i />
                        {a.condition}
                      </span>
                    </td>
                    <td data-label="Sử dụng">
                      <Status
                        value={assetState(db, a)}
                        good={available(db, a.id)}
                      />
                    </td>
                    <td data-label="Thao tác">
                      <a
                        className="text-link"
                        href={'#/assets/' + a.id}
                        aria-label={'Chi tiết ' + a.id}
                      >
                        Chi tiết
                        <ChevronRight size={15} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="table-bottom">
          <span>
            Hiển thị {rows.length ? (current - 1) * 8 + 1 : 0}–
            {Math.min(current * 8, rows.length)} / {rows.length} tài sản
          </span>
          <div className="pagination">
            <button
              aria-label="Trang trước"
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              {current} / {pages}
            </span>
            <button
              aria-label="Trang tiếp"
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>
    </section>
  );
}
