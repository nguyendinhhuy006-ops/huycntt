import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Mail,
  Monitor,
  Pencil,
  Phone,
  Plus,
  Search,
  Tags,
  Truck,
  X,
  LayoutGrid,
  List,
  ArrowDownUp,
  Info,
  MapPin,
  Clock3,
  Projector,
  Laptop,
  Mic,
  Cable,
  ExternalLink,
} from 'lucide-react';
import type { CatalogEntry, Database } from '../domain/domain';
import { assetState, available, csvCell } from '../domain/domain';
import {
  contactHref,
  missingCatalogInfo,
  relatedAssets,
  saveCatalog,
  type CatalogKind,
} from '../domain/catalog-domain';
import { downloadCsv } from '../utils/downloadCsv';
import '../styles/catalog.css';

const titles = { categories: 'Loại thiết bị', suppliers: 'Nhà cung cấp' };
const statusLabel = (kind: CatalogKind, active = true) =>
  kind === 'categories'
    ? active
      ? 'Đang sử dụng'
      : 'Ngừng sử dụng'
    : active
      ? 'Đang hợp tác'
      : 'Ngừng hợp tác';
const searchText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
const path = (kind: CatalogKind, id?: string) =>
  '#/' + kind + (id ? '/' + encodeURIComponent(id) : '');
function Status({ kind, entry }: { kind: CatalogKind; entry: CatalogEntry }) {
  return (
    <span className={'badge ' + (entry.active !== false ? 'green' : 'red')}>
      {statusLabel(kind, entry.active !== false)}
    </span>
  );
}
function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={'field ' + (wide ? 'catalog-wide' : '')}>
      <span>{label}</span>
      {children}
    </label>
  );
}
function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: number;
  hint: string;
}) {
  const Icon = label.includes('Tổng')
    ? Building2
    : label.includes('Ngừng') || label.includes('kiểm tra')
      ? Clock3
      : label.includes('Tài sản')
        ? Monitor
        : CheckCircle2;
  return (
    <article className="stat-card">
      <div>
        <span className="stat-top">{label}</span>
        <strong className="stat-number">
          {String(value).padStart(2, '0')}
        </strong>
        <div className="stat-note">{hint}</div>
      </div>
      <span className="catalog-stat-icon">
        <Icon size={20} />
      </span>
    </article>
  );
}
function CategorySymbol({ name }: { name: string }) {
  const key = searchText(name);
  const Icon = key.includes('chieu')
    ? Projector
    : key.includes('may tinh')
      ? Laptop
      : key.includes('am thanh')
        ? Mic
        : key.includes('phu kien')
          ? Cable
          : Monitor;
  return <Icon size={23} />;
}
function ContactLink({
  type,
  value,
  children,
}: {
  type: 'email' | 'phone' | 'website';
  value?: string;
  children: ReactNode;
}) {
  const href = contactHref(type, value);
  return href ? (
    <a
      className="catalog-contact-link"
      href={href}
      {...(type === 'website'
        ? { target: '_blank', rel: 'noopener noreferrer' }
        : {})}
    >
      {children}
    </a>
  ) : (
    <>{children}</>
  );
}

export default function Catalog({
  kind,
  id,
  db,
  commit,
}: {
  kind: CatalogKind;
  id?: string;
  db: Database;
  commit: (db: Database, message: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<CatalogEntry | 'new' | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [view, setView] = useState<'table' | 'cards'>('table');
  const [sort, setSort] = useState('name');
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const selected = id
    ? db[kind].find((e) => encodeURIComponent(e.id) === id)
    : undefined;
  const rows = db[kind]
    .filter(
      (e) =>
        searchText(
          [
            e.id,
            e.name,
            e.code,
            e.detail,
            e.contactName,
            e.phone,
            e.email,
            e.taxCode,
            e.address,
          ].join(' '),
        ).includes(searchText(query)) &&
        (status === 'all' || (e.active !== false) === (status === 'active')) &&
        (!onlyIncomplete || missingCatalogInfo(kind, e).length > 0),
    )
    .sort((a, b) =>
      sort === 'assets'
        ? relatedAssets(db, kind, b).length -
            relatedAssets(db, kind, a).length ||
          a.name.localeCompare(b.name, 'vi')
        : sort === 'updated'
          ? (b.updatedAt || '').localeCompare(a.updatedAt || '') ||
            a.name.localeCompare(b.name, 'vi')
          : a.name.localeCompare(b.name, 'vi'),
    );
  const pages = Math.max(1, Math.ceil(rows.length / 8));
  const current = Math.min(page, pages);
  const suppliers = kind === 'suppliers';
  const noun = suppliers ? 'nhà cung cấp' : 'loại thiết bị';
  const linked = selected ? relatedAssets(db, kind, selected) : [];
  const active = db[kind].filter((e) => e.active !== false).length;
  const assets = db.assets.filter((a) =>
    db[kind].some((e) =>
      suppliers ? a.supplier === e.id : a.category === e.name,
    ),
  );
  const incomplete = db[kind].filter(
    (e) => missingCatalogInfo(kind, e).length > 0,
  );
  const selectedMissing = selected ? missingCatalogInfo(kind, selected) : [];
  const activity = selected
    ? db.audit
        .filter((log) => log.message.includes(` ${selected.id} · `))
        .slice(0, 4)
    : [];

  function exportList() {
    const headers = suppliers
      ? [
          'Mã NCC',
          'Tên nhà cung cấp',
          'Người liên hệ',
          'Điện thoại',
          'Email',
          'Mã số thuế',
          'Địa chỉ',
          'Website',
          'Trạng thái',
          'Số tài sản',
          'Ghi chú',
        ]
      : [
          'Mã loại',
          'Tên loại',
          'Mã viết tắt',
          'Đơn vị tính',
          'Bảo hành tham khảo (tháng)',
          'Trạng thái',
          'Số tài sản',
          'Mô tả',
        ];
    const values = rows.map((e) =>
      suppliers
        ? [
            e.id,
            e.name,
            e.contactName,
            e.phone,
            e.email,
            e.taxCode,
            e.address,
            e.website,
            statusLabel(kind, e.active !== false),
            relatedAssets(db, kind, e).length,
            e.detail,
          ]
        : [
            e.id,
            e.name,
            e.code || e.id,
            e.unit || 'Chiếc',
            e.warrantyMonths,
            statusLabel(kind, e.active !== false),
            relatedAssets(db, kind, e).length,
            e.detail,
          ],
    );
    downloadCsv(
      suppliers ? 'nha-cung-cap.csv' : 'loai-thiet-bi.csv',
      [headers, ...values],
      csvCell,
    );
  }
  async function save(entry: CatalogEntry) {
    const next = saveCatalog(
      db,
      kind,
      entry,
      editing === 'new' || !editing ? undefined : editing.id,
    );
    if (await commit(next, `Đã lưu ${noun} ${entry.name}.`)) setEditing(null);
  }
  return (
    <section
      className={
        'catalog-workspace ' +
        (suppliers ? 'supplier-workspace' : 'category-workspace')
      }
    >
      {id && !selected ? (
        <section className="card catalog-empty">
          <Search size={30} />
          <h1>Không tìm thấy {noun}</h1>
          <p>Hồ sơ không tồn tại trong dữ liệu hiện tại.</p>
          <a className="button secondary" href={path(kind)}>
            Về danh sách
          </a>
        </section>
      ) : selected ? (
        <>
          <a className="back-link" href={path(kind)}>
            <ChevronLeft size={16} /> Danh sách {noun}
          </a>
          <div className="page-heading">
            <div>
              <span className="catalog-eyebrow">
                {selected.id} / HỒ SƠ {suppliers ? 'ĐỐI TÁC' : 'DANH MỤC'}
              </span>
              <h1>{selected.name}</h1>
              <p>
                {suppliers
                  ? 'Thông tin đối tác và các tài sản đã cung cấp.'
                  : 'Thông tin phân loại và toàn bộ thiết bị liên quan.'}
              </p>
            </div>
            <button className="button" onClick={() => setEditing(selected)}>
              <Pencil size={16} /> Chỉnh sửa hồ sơ
            </button>
          </div>
          <div className="catalog-profile-banner">
            <span className="profile-monogram">
              {suppliers ? (
                selected.name
                  .split(' ')
                  .slice(-2)
                  .map((s) => s[0])
                  .join('')
                  .toUpperCase()
              ) : (
                <CategorySymbol name={selected.name} />
              )}
            </span>
            <div className="profile-banner-copy">
              <span className="catalog-eyebrow">
                {suppliers ? 'HỒ SƠ NHÀ CUNG CẤP' : 'DANH MỤC THIẾT BỊ'}
              </span>
              <strong>
                {suppliers
                  ? selected.contactName
                    ? 'Đầu mối: ' + selected.contactName
                    : 'Chưa có người phụ trách'
                  : selected.detail || 'Chưa có mô tả cho loại thiết bị'}
              </strong>
              <span>
                {suppliers ? (
                  <>
                    <MapPin size={13} />
                    {selected.address || 'Chưa cập nhật địa chỉ'}
                  </>
                ) : (
                  <>
                    <Tags size={13} />
                    {selected.code || selected.id} <i /> Đơn vị:{' '}
                    {selected.unit || 'Chiếc'}
                  </>
                )}
              </span>
            </div>
            <div className="profile-quick-contact">
              {suppliers && contactHref('phone', selected.phone) && (
                <ContactLink type="phone" value={selected.phone}>
                  <Phone size={15} /> Gọi liên hệ
                </ContactLink>
              )}
              {suppliers && contactHref('email', selected.email) && (
                <ContactLink type="email" value={selected.email}>
                  <Mail size={15} /> Soạn email
                </ContactLink>
              )}
              <Status kind={kind} entry={selected} />
            </div>
          </div>
          {selectedMissing.length > 0 && (
            <div className="catalog-quality-note">
              <Info size={17} />
              <div>
                <strong>Hồ sơ cần bổ sung thông tin</strong>
                <span>
                  Còn thiếu {selectedMissing.join(', ')} để dễ tra cứu khi sử
                  dụng.
                </span>
              </div>
              <button
                onClick={() => setEditing(selected)}
                className="text-link"
              >
                Bổ sung hồ sơ <ChevronRight size={15} />
              </button>
            </div>
          )}
          <div className="stats-grid catalog-stats">
            <Stat
              label="Tài sản liên quan"
              value={linked.length}
              hint="Tính trực tiếp từ danh sách thiết bị"
            />
            <Stat
              label="Sẵn sàng sử dụng"
              value={linked.filter((a) => available(db, a.id)).length}
              hint="Tình trạng tốt, chưa được mượn"
            />
            <Stat
              label="Đang được mượn"
              value={
                linked.filter((a) => assetState(db, a) === 'Đang mượn').length
              }
              hint="Chưa hoàn trả theo phiếu"
            />
            <Stat
              label="Cần kiểm tra"
              value={linked.filter((a) => a.condition !== 'Tốt').length}
              hint="Tài sản hỏng hoặc đang bảo trì"
            />
          </div>
          <div className="catalog-detail-grid">
            <section className="card padded catalog-profile">
              <div className="catalog-profile-head">
                <span className="catalog-symbol">
                  {suppliers ? <Truck size={24} /> : <Tags size={24} />}
                </span>
                <div>
                  <h2>
                    {suppliers
                      ? 'Thông tin nhà cung cấp'
                      : 'Thông tin loại thiết bị'}
                  </h2>
                  <Status kind={kind} entry={selected} />
                </div>
              </div>
              <dl>
                {(suppliers
                  ? [
                      ['Mã nhà cung cấp', selected.id],
                      ['Tên nhà cung cấp', selected.name],
                      ['Người liên hệ', selected.contactName],
                      ['Điện thoại', selected.phone],
                      ['Email', selected.email],
                      ['Mã số thuế', selected.taxCode],
                      ['Địa chỉ', selected.address],
                      ['Website', selected.website],
                    ]
                  : [
                      ['Mã loại', selected.id],
                      ['Tên loại', selected.name],
                      ['Mã viết tắt', selected.code || selected.id],
                      ['Đơn vị tính', selected.unit || 'Chiếc'],
                      [
                        'Bảo hành tham khảo',
                        selected.warrantyMonths === undefined
                          ? undefined
                          : `${selected.warrantyMonths} tháng`,
                      ],
                    ]
                ).map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      {!value ? (
                        <span className="subtle">Chưa cập nhật</span>
                      ) : label === 'Điện thoại' ? (
                        <ContactLink type="phone" value={value}>
                          {value}
                        </ContactLink>
                      ) : label === 'Email' ? (
                        <ContactLink type="email" value={value}>
                          {value}
                        </ContactLink>
                      ) : label === 'Website' ? (
                        <ContactLink type="website" value={value}>
                          {value}
                          <ExternalLink size={12} />
                        </ContactLink>
                      ) : (
                        value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="catalog-description">
                <h3>{suppliers ? 'Ghi chú hợp tác' : 'Mô tả'}</h3>
                <p>{selected.detail || 'Chưa có thông tin bổ sung.'}</p>
              </div>
              {!suppliers && (
                <p className="form-hint">
                  Bảo hành tham khảo của loại không thay thế thời hạn bảo hành
                  của từng tài sản hoặc hợp đồng.
                </p>
              )}
              {selected.active === false && (
                <div className="catalog-notice">
                  Hồ sơ đã ngừng sử dụng cho lựa chọn mới. Tài sản và lịch sử
                  liên quan vẫn được giữ nguyên.
                </div>
              )}
            </section>
            <section className="card catalog-linked">
              <div className="card-title">
                <div>
                  <h2>
                    Thiết bị liên quan{' '}
                    <span className="count">{linked.length}</span>
                  </h2>
                  <p>
                    {suppliers
                      ? 'Các tài sản được cung cấp bởi đối tác này'
                      : 'Các tài sản hiện thuộc loại thiết bị này'}
                  </p>
                </div>
              </div>
              {linked.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>TÀI SẢN</th>
                        <th>PHÒNG</th>
                        <th>SỬ DỤNG</th>
                      </tr>
                    </thead>
                    <tbody>
                      {linked.map((a) => (
                        <tr key={a.id}>
                          <td>
                            <a
                              className="catalog-asset-link"
                              href={'#/assets/' + a.id}
                            >
                              <strong>{a.name}</strong>
                              <small>
                                {a.id} · {a.category}
                              </small>
                            </a>
                          </td>
                          <td>{a.room === 'KHO' ? 'Kho thiết bị' : a.room}</td>
                          <td>
                            <span
                              className={
                                'badge ' +
                                (available(db, a.id)
                                  ? 'green'
                                  : assetState(db, a) === 'Đang mượn'
                                    ? 'blue'
                                    : 'red')
                              }
                            >
                              {assetState(db, a)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="catalog-empty">
                  <Monitor size={28} />
                  <h3>Chưa có tài sản liên quan</h3>
                  <p>Chọn {noun} này khi tạo hoặc sửa thiết bị.</p>
                </div>
              )}
              <div className="card-foot">
                Số lượng được tính từ tài sản thực tế, không nhập thủ công.
              </div>
              <div className="catalog-readiness">
                <div>
                  <span>Tài sản sẵn sàng</span>
                  <strong>
                    {linked.filter((a) => available(db, a.id)).length}/
                    {linked.length}
                  </strong>
                </div>
                <div className="track">
                  <span
                    style={{
                      width:
                        (linked.filter((a) => available(db, a.id)).length /
                          Math.max(1, linked.length)) *
                          100 +
                        '%',
                    }}
                  />
                </div>
                <small>
                  Tình trạng tốt và không nằm trong phiếu đang mượn.
                </small>
              </div>
            </section>
          </div>
          <section className="card catalog-audit">
            <div className="card-title">
              <div>
                <h2>Lịch sử cập nhật hồ sơ</h2>
                <p>Những thay đổi đã ghi nhận trong ứng dụng</p>
              </div>
              <Clock3 size={19} />
            </div>
            {activity.length ? (
              activity.map((log) => (
                <div className="catalog-audit-row" key={log.id}>
                  <span className="history-dot" />
                  <div>
                    <strong>{log.message}</strong>
                    <time dateTime={log.at}>
                      {new Date(log.at).toLocaleString('vi-VN')}
                    </time>
                  </div>
                </div>
              ))
            ) : (
              <p className="catalog-no-history">
                Chưa có lịch sử chỉnh sửa hồ sơ này. Các lần lưu tiếp theo sẽ
                được ghi nhận.
              </p>
            )}
            {selected.updatedAt && (
              <div className="card-foot">
                Cập nhật gần nhất:{' '}
                {new Date(selected.updatedAt).toLocaleString('vi-VN')}
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <div className="page-heading">
            <div>
              <span className="catalog-eyebrow">
                DANH MỤC /{' '}
                {suppliers ? 'ĐỐI TÁC CUNG ỨNG' : 'PHÂN LOẠI TÀI SẢN'}
              </span>
              <h1>{titles[kind]}</h1>
              <p>
                {suppliers
                  ? 'Quản lý đối tác, thông tin liên hệ và thiết bị đã cung cấp.'
                  : 'Chuẩn hóa phân loại, đơn vị tính và thông tin thiết bị giảng dạy.'}
              </p>
            </div>
            <div className="heading-actions">
              <button className="button secondary" onClick={exportList}>
                <Download size={16} /> Xuất CSV
              </button>
              <button className="button" onClick={() => setEditing('new')}>
                <Plus size={17} /> Thêm {noun}
              </button>
            </div>
          </div>
          <div className="stats-grid catalog-stats">
            <Stat
              label={suppliers ? 'Tổng nhà cung cấp' : 'Tổng loại thiết bị'}
              value={db[kind].length}
              hint="Được quản lý trong hệ thống"
            />
            <Stat
              label={suppliers ? 'Đang hợp tác' : 'Đang sử dụng'}
              value={active}
              hint="Có thể chọn khi thêm thiết bị"
            />
            <Stat
              label={suppliers ? 'Ngừng hợp tác' : 'Ngừng sử dụng'}
              value={db[kind].length - active}
              hint="Giữ hồ sơ và lịch sử tài sản"
            />
            <Stat
              label="Tài sản liên quan"
              value={assets.length}
              hint="Tổng số tài sản thuộc danh mục"
            />
          </div>
          <div className="catalog-context">
            <span className="catalog-context-icon">
              {suppliers ? <Truck size={22} /> : <Tags size={22} />}
            </span>
            <div>
              <strong>
                {suppliers
                  ? 'Đối tác rõ ràng, phối hợp dễ dàng.'
                  : 'Phân loại tốt, quản lý nhẹ nhàng.'}
              </strong>
              <p>
                {suppliers
                  ? 'Tập trung hồ sơ liên hệ và theo dõi tài sản của từng đối tác.'
                  : 'Một hệ thống danh mục thống nhất cho tất cả phòng học.'}
              </p>
            </div>
            <button
              className={'catalog-health ' + (onlyIncomplete ? 'selected' : '')}
              onClick={() => {
                setOnlyIncomplete(!onlyIncomplete);
                setPage(1);
              }}
              aria-pressed={onlyIncomplete}
              disabled={incomplete.length === 0 && !onlyIncomplete}
            >
              <span>
                {incomplete.length ? (
                  <Info size={16} />
                ) : (
                  <CheckCircle2 size={16} />
                )}
              </span>
              {onlyIncomplete
                ? 'Hiện tất cả hồ sơ'
                : incomplete.length
                  ? `${incomplete.length} hồ sơ cần bổ sung`
                  : 'Hồ sơ đủ thông tin cơ bản'}
              <ChevronRight size={15} />
            </button>
          </div>
          <section className="card">
            <div className="table-toolbar">
              <div>
                <h2>
                  Danh sách {noun} <span className="count">{rows.length}</span>
                </h2>
                <p>
                  {suppliers
                    ? 'Mở hồ sơ để xem liên hệ và thiết bị cung ứng'
                    : 'Mỗi loại có mã riêng và danh sách tài sản liên quan'}
                </p>
              </div>
              <div className="filter-inline">
                <label className="search">
                  <Search size={17} />
                  <input
                    aria-label={'Tìm ' + noun}
                    placeholder={
                      suppliers
                        ? 'Tên, mã, người liên hệ, điện thoại…'
                        : 'Tên loại, mã, mô tả…'
                    }
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPage(1);
                    }}
                  />
                </label>
                <select
                  aria-label={'Trạng thái ' + noun}
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="active">{statusLabel(kind, true)}</option>
                  <option value="inactive">{statusLabel(kind, false)}</option>
                </select>
              </div>
            </div>
            <div className="catalog-controls">
              <div
                className="catalog-status-tabs"
                aria-label="Lọc nhanh trạng thái"
              >
                {[
                  ['all', 'Tất cả', db[kind].length],
                  [
                    'active',
                    suppliers ? 'Đang hợp tác' : 'Đang sử dụng',
                    active,
                  ],
                  [
                    'inactive',
                    suppliers ? 'Ngừng hợp tác' : 'Ngừng sử dụng',
                    db[kind].length - active,
                  ],
                ].map(([key, label, count]) => (
                  <button
                    key={key}
                    className={status === key ? 'selected' : ''}
                    aria-pressed={status === key}
                    onClick={() => {
                      setStatus(String(key));
                      setPage(1);
                    }}
                  >
                    {label}
                    <span>{count}</span>
                  </button>
                ))}
              </div>
              <div className="catalog-view-tools">
                <label className="catalog-sort">
                  <ArrowDownUp size={14} />
                  <select
                    aria-label="Sắp xếp danh mục"
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="name">Tên A → Z</option>
                    <option value="assets">Nhiều tài sản nhất</option>
                    <option value="updated">Cập nhật gần nhất</option>
                  </select>
                </label>
                <div className="catalog-view-toggle" aria-label="Kiểu hiển thị">
                  <button
                    aria-label="Xem dạng bảng"
                    aria-pressed={view === 'table'}
                    onClick={() => setView('table')}
                  >
                    <List size={17} />
                  </button>
                  <button
                    aria-label="Xem dạng thẻ"
                    aria-pressed={view === 'cards'}
                    onClick={() => setView('cards')}
                  >
                    <LayoutGrid size={17} />
                  </button>
                </div>
              </div>
            </div>
            {rows.length ? (
              view === 'cards' ? (
                <CatalogCards
                  kind={kind}
                  rows={rows.slice((current - 1) * 8, current * 8)}
                  db={db}
                  edit={setEditing}
                />
              ) : (
                <div className="table-wrap">
                  <table className="catalog-table">
                    <thead>
                      <tr>
                        <th>{suppliers ? 'NHÀ CUNG CẤP' : 'LOẠI THIẾT BỊ'}</th>
                        <th>{suppliers ? 'NGƯỜI LIÊN HỆ' : 'MÃ VIẾT TẮT'}</th>
                        <th>
                          {suppliers ? 'THÔNG TIN LIÊN HỆ' : 'ĐƠN VỊ TÍNH'}
                        </th>
                        <th>TÀI SẢN</th>
                        <th>TRẠNG THÁI</th>
                        <th>THAO TÁC</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice((current - 1) * 8, current * 8).map((e) => (
                        <tr key={e.id}>
                          <td
                            data-label={
                              suppliers ? 'Nhà cung cấp' : 'Loại thiết bị'
                            }
                          >
                            <a className="catalog-name" href={path(kind, e.id)}>
                              <span className="catalog-list-icon">
                                {suppliers ? (
                                  <Building2 size={19} />
                                ) : (
                                  <Tags size={19} />
                                )}
                              </span>
                              <span>
                                <strong>{e.name}</strong>
                                <small>{e.id}</small>
                              </span>
                            </a>
                          </td>
                          <td
                            data-label={
                              suppliers ? 'Người liên hệ' : 'Mã viết tắt'
                            }
                          >
                            {suppliers ? (
                              e.contactName || (
                                <span className="subtle">Chưa cập nhật</span>
                              )
                            ) : (
                              <span className="catalog-code">
                                {e.code || e.id}
                              </span>
                            )}
                          </td>
                          <td
                            data-label={suppliers ? 'Liên hệ' : 'Đơn vị tính'}
                          >
                            {suppliers ? (
                              <div className="catalog-contacts">
                                {e.phone && (
                                  <span>
                                    <Phone size={12} />
                                    {e.phone}
                                  </span>
                                )}
                                {e.email && (
                                  <span>
                                    <Mail size={12} />
                                    {e.email}
                                  </span>
                                )}
                                {!e.phone && !e.email && (
                                  <span className="subtle">Chưa cập nhật</span>
                                )}
                              </div>
                            ) : (
                              e.unit || 'Chiếc'
                            )}
                          </td>
                          <td data-label="Tài sản">
                            <a
                              className="catalog-asset-count"
                              aria-label={'Xem tài sản của ' + e.name}
                              href={path(kind, e.id)}
                            >
                              {relatedAssets(db, kind, e).length}
                              <ChevronRight size={13} />
                            </a>
                          </td>
                          <td data-label="Trạng thái">
                            <Status kind={kind} entry={e} />
                          </td>
                          <td data-label="Thao tác">
                            <div className="row-actions">
                              <a className="text-link" href={path(kind, e.id)}>
                                Chi tiết <ArrowUpRight size={13} />
                              </a>
                              <button
                                className="text-link"
                                onClick={() => setEditing(e)}
                              >
                                Chỉnh sửa
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <div className="catalog-empty">
                <Search size={28} />
                <h3>Không tìm thấy {noun}</h3>
                <p>Thử thay đổi từ khóa hoặc trạng thái.</p>
                <button
                  className="text-link"
                  onClick={() => {
                    setQuery('');
                    setStatus('all');
                  }}
                >
                  Xóa bộ lọc
                </button>
              </div>
            )}
            <div className="table-bottom">
              <span>
                Hiển thị {rows.length ? (current - 1) * 8 + 1 : 0}–
                {Math.min(current * 8, rows.length)} / {rows.length} {noun}
              </span>
              <div className="pagination">
                <button
                  aria-label="Trang danh mục trước"
                  disabled={current === 1}
                  onClick={() => setPage(current - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>
                  {current} / {pages}
                </span>
                <button
                  aria-label="Trang danh mục tiếp"
                  disabled={current === pages}
                  onClick={() => setPage(current + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </section>
          <div className="catalog-bottom-note">
            <Check size={15} />
            <span>
              {suppliers
                ? 'Thông tin liên hệ trong dữ liệu mẫu chỉ để minh họa.'
                : 'Một loại có nhiều tài sản; mỗi tài sản vẫn có mã định danh riêng.'}{' '}
              Ngừng sử dụng không xóa hồ sơ.
            </span>
          </div>
        </>
      )}
      {editing && (
        <CatalogDialog
          kind={kind}
          entry={editing === 'new' ? undefined : editing}
          close={() => setEditing(null)}
          save={save}
        />
      )}
    </section>
  );
}

function CatalogCards({
  kind,
  rows,
  db,
  edit,
}: {
  kind: CatalogKind;
  rows: CatalogEntry[];
  db: Database;
  edit: (entry: CatalogEntry) => void;
}) {
  const supplier = kind === 'suppliers';
  return (
    <div className="catalog-cards">
      {rows.map((entry, index) => {
        const assets = relatedAssets(db, kind, entry);
        const ready = assets.filter((a) => available(db, a.id)).length;
        const missing = missingCatalogInfo(kind, entry);
        return (
          <article
            className={'catalog-record-card palette-' + (index % 4)}
            key={entry.id}
          >
            <div className="record-card-top">
              <a
                className="record-symbol"
                href={path(kind, entry.id)}
                aria-label={'Mở hồ sơ ' + entry.name}
              >
                {supplier ? (
                  entry.name
                    .split(' ')
                    .slice(-2)
                    .map((s) => s[0])
                    .join('')
                    .toUpperCase()
                ) : (
                  <CategorySymbol name={entry.name} />
                )}
              </a>
              <Status kind={kind} entry={entry} />
            </div>
            <a className="record-card-name" href={path(kind, entry.id)}>
              <h3>{entry.name}</h3>
              <span>
                {entry.id}
                {!supplier && (
                  <>
                    {' '}
                    <i /> {entry.code || entry.id}
                  </>
                )}
              </span>
            </a>
            {supplier ? (
              <div className="record-card-contacts">
                <p>
                  <Building2 size={14} />
                  {entry.contactName || 'Chưa có người liên hệ'}
                </p>
                <p>
                  <Phone size={14} />
                  {entry.phone ? (
                    <ContactLink type="phone" value={entry.phone}>
                      {entry.phone}
                    </ContactLink>
                  ) : (
                    'Chưa cập nhật điện thoại'
                  )}
                </p>
                <p>
                  <Mail size={14} />
                  {entry.email ? (
                    <ContactLink type="email" value={entry.email}>
                      {entry.email}
                    </ContactLink>
                  ) : (
                    'Chưa cập nhật email'
                  )}
                </p>
              </div>
            ) : (
              <>
                <p className="record-description">
                  {entry.detail || 'Chưa có mô tả.'}
                </p>
                <div className="record-meta">
                  <span>
                    Đơn vị: <strong>{entry.unit || 'Chiếc'}</strong>
                  </span>
                  <span>
                    Bảo hành:{' '}
                    <strong>
                      {entry.warrantyMonths === undefined
                        ? '—'
                        : `${entry.warrantyMonths} tháng`}
                    </strong>
                  </span>
                </div>
              </>
            )}
            {missing.length > 0 && (
              <span className="record-quality">
                <Info size={13} /> Thiếu {missing.length} thông tin cơ bản
              </span>
            )}
            <div className="record-asset-summary">
              <div>
                <span>{assets.length} tài sản</span>
                <strong>{ready} sẵn sàng</strong>
              </div>
              <div className="track">
                <span
                  style={{
                    width: (ready / Math.max(1, assets.length)) * 100 + '%',
                  }}
                />
              </div>
            </div>
            <div className="record-card-footer">
              <a href={path(kind, entry.id)}>
                Xem hồ sơ <ArrowUpRight size={14} />
              </a>
              <button
                aria-label={'Chỉnh sửa ' + entry.name}
                onClick={() => edit(entry)}
              >
                <Pencil size={14} />
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function CatalogDialog({
  kind,
  entry,
  close,
  save,
}: {
  kind: CatalogKind;
  entry?: CatalogEntry;
  close: () => void;
  save: (e: CatalogEntry) => void | Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const supplier = kind === 'suppliers';
  const noun = supplier ? 'nhà cung cấp' : 'loại thiết bị';
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    dialog.current?.showModal();
    return () => {
      previous?.focus();
    };
  }, []);
  const requestClose = () => {
    if (!dirty || window.confirm('Bỏ các thay đổi chưa lưu?')) close();
  };
  return (
    <dialog
      ref={dialog}
      className="modal catalog-modal"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
    >
      <div className="modal-heading">
        <div>
          <span className="catalog-eyebrow">
            {supplier ? 'HỒ SƠ ĐỐI TÁC' : 'THÔNG TIN PHÂN LOẠI'}
          </span>
          <h2>
            {entry ? 'Chỉnh sửa' : 'Thêm'} {noun}
          </h2>
        </div>
        <button
          className="icon-btn"
          aria-label="Đóng biểu mẫu"
          onClick={requestClose}
        >
          <X size={20} />
        </button>
      </div>
      <form
        noValidate
        onChange={() => setDirty(true)}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const value = (key: string) => String(f.get(key) || '').trim();
          try {
            await save({
              ...entry,
              id: value('id'),
              name: value('name'),
              detail: value('detail'),
              active: value('active') === 'true',
              ...(supplier
                ? {
                    contactName: value('contactName'),
                    phone: value('phone'),
                    email: value('email'),
                    address: value('address'),
                    taxCode: value('taxCode'),
                    website: value('website'),
                  }
                : {
                    code: value('code'),
                    unit: value('unit'),
                    warrantyMonths:
                      value('warrantyMonths') === ''
                        ? undefined
                        : Number(value('warrantyMonths')),
                  }),
            });
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <p className="form-hint">
          Các trường có dấu * là bắt buộc. Mã được giữ cố định sau khi tạo hồ
          sơ.
        </p>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="catalog-form-section">
          <h3>Thông tin chung</h3>
          <div className="form-grid">
            <Field label={(supplier ? 'Mã nhà cung cấp' : 'Mã loại') + ' *'}>
              <input
                name="id"
                required
                readOnly={!!entry}
                defaultValue={entry?.id}
                maxLength={40}
                placeholder={supplier ? 'Ví dụ: NCC-03' : 'Ví dụ: L-06'}
              />
            </Field>
            <Field
              label={
                (supplier ? 'Tên nhà cung cấp' : 'Tên loại thiết bị') + ' *'
              }
            >
              <input
                name="name"
                required
                defaultValue={entry?.name}
                maxLength={160}
                placeholder={
                  supplier ? 'Tên đơn vị cung cấp' : 'Ví dụ: Thiết bị mạng'
                }
              />
            </Field>
            {!supplier && (
              <>
                <Field label="Mã viết tắt *">
                  <input
                    name="code"
                    defaultValue={entry?.code || entry?.id}
                    required
                    maxLength={20}
                    placeholder="Ví dụ: TBM"
                  />
                </Field>
                <Field label="Đơn vị tính *">
                  <input
                    name="unit"
                    defaultValue={entry?.unit || 'Chiếc'}
                    required
                    maxLength={30}
                    placeholder="Chiếc, bộ, máy…"
                    list="catalog-units"
                  />
                  <datalist id="catalog-units">
                    <option>Chiếc</option>
                    <option>Bộ</option>
                    <option>Máy</option>
                    <option>Cái</option>
                  </datalist>
                </Field>
                <Field label="Bảo hành tham khảo (tháng)">
                  <input
                    name="warrantyMonths"
                    type="number"
                    min={0}
                    max={240}
                    step={1}
                    defaultValue={entry?.warrantyMonths}
                    placeholder="Chưa xác định"
                  />
                </Field>
              </>
            )}
            <Field label="Trạng thái">
              <select
                name="active"
                defaultValue={String(entry?.active !== false)}
              >
                <option value="true">{statusLabel(kind, true)}</option>
                <option value="false">{statusLabel(kind, false)}</option>
              </select>
            </Field>
          </div>
        </div>
        {supplier && (
          <div className="catalog-form-section">
            <h3>Thông tin liên hệ & doanh nghiệp</h3>
            <div className="form-grid">
              <Field label="Người liên hệ">
                <input
                  name="contactName"
                  defaultValue={entry?.contactName}
                  maxLength={120}
                  placeholder="Họ và tên người phụ trách"
                />
              </Field>
              <Field label="Số điện thoại">
                <input
                  name="phone"
                  type="tel"
                  defaultValue={entry?.phone}
                  maxLength={30}
                  placeholder="Ví dụ: 0901 234 567"
                />
              </Field>
              <Field label="Email">
                <input
                  name="email"
                  type="email"
                  defaultValue={entry?.email}
                  maxLength={160}
                  placeholder="lienhe@example.com"
                />
              </Field>
              <Field label="Mã số thuế">
                <input
                  name="taxCode"
                  defaultValue={entry?.taxCode}
                  maxLength={40}
                  placeholder="Nhập nếu có"
                />
              </Field>
              <Field label="Website">
                <input
                  name="website"
                  type="url"
                  defaultValue={entry?.website}
                  maxLength={300}
                  placeholder="https://example.com"
                />
              </Field>
              <Field label="Địa chỉ">
                <input
                  name="address"
                  defaultValue={entry?.address}
                  maxLength={300}
                  placeholder="Địa chỉ liên hệ"
                />
              </Field>
            </div>
          </div>
        )}
        <div className="catalog-form-section">
          <Field
            label={supplier ? 'Ghi chú hợp tác' : 'Mô tả loại thiết bị'}
            wide
          >
            <textarea
              name="detail"
              rows={3}
              defaultValue={entry?.detail}
              maxLength={2000}
              placeholder={
                supplier
                  ? 'Lĩnh vực cung cấp, đầu mối bảo hành, lưu ý khi liên hệ…'
                  : 'Đặc điểm, phạm vi sử dụng của nhóm thiết bị…'
              }
            />
          </Field>
        </div>
        <div className="catalog-notice">
          {supplier
            ? 'Ngừng hợp tác sẽ ẩn nhà cung cấp khỏi lựa chọn mới, không xóa thiết bị hoặc lịch sử.'
            : 'Khi đổi tên loại, các tài sản liên quan sẽ được cập nhật cùng lúc. Bảo hành là thông tin tham khảo.'}
        </div>
        <div className="form-actions">
          <button
            type="button"
            className="button secondary"
            onClick={requestClose}
          >
            Hủy
          </button>
          <button type="submit" className="button">
            <Check size={16} /> Lưu {noun}
          </button>
        </div>
      </form>
    </dialog>
  );
}
