import RoomAssets from '../components/RoomAssets';
import AccountFields, {
  accountFieldsFromForm,
} from '../components/AccountFields';
import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronLeft,
  Download,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import type { Database, Person, Role, Room } from '../domain/domain';
import {
  available,
  assetState,
  csvCell,
  isOutstanding,
  roles,
} from '../domain/domain';
import { contactHref } from '../domain/catalog-domain';
import { savePerson, saveRoom } from '../domain/workspace-domain';
import { downloadCsv } from '../utils/downloadCsv';
import { Dialog, Empty, Field, Header, Stats, Status } from '../components/UI';
const norm = (s: string) =>
  s
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
export default function Directory({
  kind,
  id,
  db,
  actorId,
  commit,
  onCreateAsset,
}: {
  kind: 'rooms' | 'people';
  id?: string;
  db: Database;
  actorId: string;
  onCreateAsset: (roomId: string) => void;
  commit: (d: Database, m: string) => Promise<boolean>;
}) {
  const roomMode = kind === 'rooms';
  const noun = roomMode ? 'phòng học' : 'nhân sự';
  const [editing, setEditing] = useState<Room | Person | 'new' | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const selected = db[kind].find((e) => e.id === id);
  const person = selected as Person | undefined;
  const room = selected as Room | undefined;
  const related = db.assets.filter((a) => a.room === id);
  const loans = db.loans.filter((l) => l.borrowerId === id);
  const rows = db[kind]
    .filter(
      (e) =>
        norm(
          [
            e.id,
            e.name,
            e.detail,
            (e as Person).email,
            (e as Room).building,
          ].join(' '),
        ).includes(norm(search)) &&
        (!filter ||
          (roomMode
            ? ((e as Room).roomStatus || 'Đang sử dụng') === filter
            : (e as Person).role === filter)),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  function exportRows() {
    downloadCsv(
      roomMode ? 'phong-hoc.csv' : 'nhan-su.csv',
      roomMode
        ? [
            [
              'Mã phòng',
              'Tên',
              'Tòa',
              'Tầng',
              'Sức chứa',
              'Trạng thái',
              'Thiết bị',
            ],
            ...rows.map((r) => [
              r.id,
              r.name,
              (r as Room).building,
              (r as Room).floor,
              (r as Room).capacity,
              (r as Room).roomStatus || 'Đang sử dụng',
              db.assets.filter((a) => a.room === r.id).length,
            ]),
          ]
        : [
            [
              'Mã',
              'Họ tên',
              'Đơn vị',
              'Email',
              'Điện thoại',
              'Vai trò',
              'Trạng thái',
            ],
            ...rows.map((p) => [
              p.id,
              p.name,
              p.detail,
              (p as Person).email,
              (p as Person).phone,
              roles[(p as Person).role],
              (p as Person).enabled ? 'Hoạt động' : 'Đã khóa',
            ]),
          ],
      csvCell,
    );
  }
  return (
    <section
      className={'directory-page ' + (roomMode ? 'rooms-page' : 'people-page')}
    >
      {id && !selected ? (
        <Empty
          text="Không tìm thấy hồ sơ."
          action={
            <a className="button secondary" href={'#/' + kind}>
              Về danh sách
            </a>
          }
        />
      ) : selected ? (
        <>
          <a href={'#/' + kind} className="back-link">
            <ChevronLeft size={16} />
            Danh sách {noun}
          </a>
          <Header
            title={selected.name}
            eyebrow={selected.id + ' / HỒ SƠ QUẢN LÝ'}
            description={
              roomMode
                ? 'Không gian học tập và toàn bộ tài sản được bố trí tại đây.'
                : 'Thông tin công tác, quyền truy cập và lịch sử mượn thiết bị.'
            }
            actions={
              <button className="button" onClick={() => setEditing(selected)}>
                <Pencil size={16} />
                Chỉnh sửa hồ sơ
              </button>
            }
          />
          <Stats
            items={
              roomMode
                ? [
                    {
                      label: 'Tài sản trong phòng',
                      value: related.length,
                      note: 'Vị trí hiện tại của tài sản',
                    },
                    {
                      label: 'Sẵn sàng sử dụng',
                      value: related.filter((a) => available(db, a.id)).length,
                      note: 'Tốt và chưa được mượn',
                    },
                    {
                      label: 'Cần kiểm tra',
                      value: related.filter((a) => a.condition !== 'Tốt')
                        .length,
                      note: 'Hỏng hoặc đang bảo trì',
                    },
                    {
                      label: 'Sức chứa',
                      value: room?.capacity || 0,
                      note: room?.capacity
                        ? 'Chỗ ngồi đã khai báo'
                        : 'Chưa cập nhật sức chứa',
                    },
                  ]
                : [
                    {
                      label: 'Tổng phiếu mượn',
                      value: loans.length,
                      note: 'Theo mã hồ sơ người mượn',
                    },
                    {
                      label: 'Phiếu đang hoạt động',
                      value: loans.filter(isOutstanding).length,
                      note: 'Đang mượn hoặc trả một phần',
                    },
                    {
                      label: 'Đã hoàn tất',
                      value: loans.filter((l) => l.status === 'Hoàn tất')
                        .length,
                      note: 'Toàn bộ tài sản đã trả',
                    },
                    {
                      label: 'Chờ duyệt',
                      value: loans.filter((l) => l.status === 'Chờ duyệt')
                        .length,
                      note: 'Yêu cầu chưa được xử lý',
                    },
                  ]
            }
          />
          <div className="detail-grid">
            <section className="card padded">
              <div className="directory-profile-icon">
                {roomMode ? <Building2 size={25} /> : <Users size={25} />}
              </div>
              <h2>Thông tin {noun}</h2>
              <dl>
                {(roomMode
                  ? [
                      ['Mã phòng', room!.id],
                      ['Tên phòng', room!.name],
                      ['Tòa nhà', room!.building],
                      ['Tầng', room!.floor],
                      [
                        'Sức chứa',
                        room!.capacity ? `${room!.capacity} chỗ` : undefined,
                      ],
                      ['Trạng thái', room!.roomStatus || 'Đang sử dụng'],
                      ['Ghi chú', room!.detail],
                    ]
                  : [
                      ['Mã hồ sơ', person!.id],
                      ['Họ tên', person!.name],
                      ['Đơn vị', person!.detail],
                      ['Chức vụ', person!.position],
                      ['Email', person!.email],
                      ['Điện thoại', person!.phone],
                      ['Vai trò', roles[person!.role]],
                      ['Trạng thái', person!.enabled ? 'Hoạt động' : 'Đã khóa'],
                    ]
                ).map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value || 'Chưa cập nhật'}</dd>
                  </div>
                ))}
              </dl>
              {roomMode ? (
                <a
                  className="button secondary"
                  href={'#/assets?room=' + encodeURIComponent(id!)}
                >
                  Xem tất cả thiết bị <ArrowRight size={16} />
                </a>
              ) : (
                contactHref('email', person?.email) && (
                  <a
                    className="button secondary"
                    href={contactHref('email', person?.email)}
                  >
                    <Mail size={16} />
                    Soạn email
                  </a>
                )
              )}
            </section>
            <section className="card">
              <div className="card-title">
                <div>
                  <h2>
                    {roomMode ? 'Thiết bị trong phòng' : 'Phiếu mượn liên quan'}
                  </h2>
                  <p>
                    {roomMode
                      ? 'Mở tài sản để xem tình trạng và lịch sử'
                      : 'Tên người mượn trên phiếu được giữ theo thời điểm tạo'}
                  </p>
                </div>
                {roomMode && (
                  <RoomAssets
                    db={db}
                    room={room!}
                    commit={commit}
                    onCreate={() => onCreateAsset(room!.id)}
                  />
                )}
              </div>
              {roomMode ? (
                related.length ? (
                  <div className="table-wrap">
                    <table className="responsive-table">
                      <thead>
                        <tr>
                          <th>TÀI SẢN</th>
                          <th>TÌNH TRẠNG</th>
                          <th>SỬ DỤNG</th>
                        </tr>
                      </thead>
                      <tbody>
                        {related.map((a) => (
                          <tr key={a.id}>
                            <td data-label="Tài sản">
                              <a
                                className="record-link"
                                href={'#/assets/' + a.id}
                              >
                                {a.name}
                                <small>{a.id}</small>
                              </a>
                            </td>
                            <td data-label="Tình trạng">{a.condition}</td>
                            <td data-label="Sử dụng">
                              <Status
                                value={assetState(db, a)}
                                good={available(db, a.id)}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty text="Chưa bố trí thiết bị trong phòng." />
                )
              ) : loans.length ? (
                <div className="table-wrap">
                  <table className="responsive-table">
                    <thead>
                      <tr>
                        <th>MÃ PHIẾU</th>
                        <th>MỤC ĐÍCH</th>
                        <th>TRẠNG THÁI</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loans.map((l) => (
                        <tr key={l.id}>
                          <td data-label="Phiếu">
                            <a className="text-link" href={'#/loans/' + l.id}>
                              {l.id}
                            </a>
                          </td>
                          <td data-label="Mục đích">{l.purpose}</td>
                          <td data-label="Trạng thái">
                            <Status value={l.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty text="Chưa có lịch sử mượn thiết bị." />
              )}
            </section>
          </div>
        </>
      ) : (
        <>
          <Header
            title={roomMode ? 'Phòng học & không gian' : 'Nhân sự & tài khoản'}
            eyebrow={roomMode ? 'KHÔNG GIAN / PHÒNG HỌC' : 'HỆ THỐNG / NHÂN SỰ'}
            description={
              roomMode
                ? 'Nắm tình trạng không gian và thiết bị trong từng phòng học.'
                : 'Hồ sơ công tác, vai trò và lịch sử mượn trong một nơi.'
            }
            actions={
              <>
                <button className="button secondary" onClick={exportRows}>
                  <Download size={16} />
                  Xuất CSV
                </button>
                <button className="button" onClick={() => setEditing('new')}>
                  <Plus size={17} />
                  Thêm {noun}
                </button>
              </>
            }
          />
          <Stats
            items={
              roomMode
                ? [
                    {
                      label: 'Tổng không gian',
                      value: db.rooms.length,
                      note: 'Phòng học và kho thiết bị',
                    },
                    {
                      label: 'Đang sử dụng',
                      value: db.rooms.filter(
                        (r) => !r.roomStatus || r.roomStatus === 'Đang sử dụng',
                      ).length,
                      note: 'Không gian đang hoạt động',
                    },
                    {
                      label: 'Bảo trì / ngừng',
                      value: db.rooms.filter(
                        (r) => r.roomStatus && r.roomStatus !== 'Đang sử dụng',
                      ).length,
                      note: 'Cần theo dõi tình trạng',
                    },
                    {
                      label: 'Tài sản đã bố trí',
                      value: db.assets.filter((a) =>
                        db.rooms.some((r) => r.id === a.room),
                      ).length,
                      note: 'Theo vị trí hiện tại',
                    },
                  ]
                : [
                    {
                      label: 'Tổng hồ sơ',
                      value: db.people.length,
                      note: 'Nhân viên và giảng viên',
                    },
                    {
                      label: 'Đang hoạt động',
                      value: db.people.filter((p) => p.enabled).length,
                      note: 'Được phép chọn người mượn',
                    },
                    {
                      label: 'Đã khóa',
                      value: db.people.filter((p) => !p.enabled).length,
                      note: 'Lịch sử được giữ lại',
                    },
                    {
                      label: 'Quản trị viên',
                      value: db.people.filter(
                        (p) => p.role === 'admin' && p.enabled,
                      ).length,
                      note: 'Phân quyền trong bản demo',
                    },
                  ]
            }
          />
          <section className="card">
            <div className="table-toolbar">
              <div>
                <h2>
                  {roomMode ? 'Danh sách không gian' : 'Danh sách hồ sơ'}{' '}
                  <span className="count">{rows.length}</span>
                </h2>
                <p>
                  {roomMode
                    ? 'Chọn phòng để xem bố trí thiết bị'
                    : 'Chọn hồ sơ để xem thông tin và phiếu mượn'}
                </p>
              </div>
              <div className="filter-inline">
                <label className="search">
                  <Search size={17} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label={'Tìm ' + noun}
                    placeholder={
                      roomMode
                        ? 'Mã phòng, tên hoặc tòa nhà…'
                        : 'Tên, mã hoặc email…'
                    }
                  />
                </label>
                <select
                  value={filter}
                  aria-label={'Lọc ' + noun}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="">
                    {roomMode ? 'Tất cả trạng thái' : 'Tất cả vai trò'}
                  </option>
                  {roomMode
                    ? ['Đang sử dụng', 'Bảo trì', 'Ngừng sử dụng'].map((s) => (
                        <option key={s}>{s}</option>
                      ))
                    : Object.entries(roles).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                </select>
              </div>
            </div>
            {rows.length ? (
              roomMode ? (
                <div className="room-grid">
                  {(rows as Room[]).map((r, index) => {
                    const assets = db.assets.filter((a) => a.room === r.id);
                    return (
                      <article
                        key={r.id}
                        className={'room-card room-tone-' + (index % 3)}
                      >
                        <div className="room-card-cover">
                          <Building2 size={34} />
                          <span>{r.id}</span>
                          <Status
                            value={r.roomStatus || 'Đang sử dụng'}
                            good={
                              !r.roomStatus || r.roomStatus === 'Đang sử dụng'
                            }
                          />
                        </div>
                        <div className="room-card-body">
                          <a href={'#/rooms/' + r.id}>
                            <h3>{r.name}</h3>
                          </a>
                          <p>
                            <MapPin size={13} />
                            {[r.building, r.floor && 'Tầng ' + r.floor]
                              .filter(Boolean)
                              .join(' · ') ||
                              r.detail ||
                              'Chưa cập nhật vị trí'}
                          </p>
                          <div className="room-metrics">
                            <span>
                              <strong>{assets.length}</strong>Tài sản
                            </span>
                            <span>
                              <strong>
                                {
                                  assets.filter((a) => available(db, a.id))
                                    .length
                                }
                              </strong>
                              Sẵn sàng
                            </span>
                            <span>
                              <strong>{r.capacity || '—'}</strong>Chỗ ngồi
                            </span>
                          </div>
                        </div>
                        <div className="room-card-footer">
                          <a href={'#/rooms/' + r.id}>
                            Xem phòng <ArrowUpRight size={14} />
                          </a>
                          <button
                            onClick={() => setEditing(r)}
                            aria-label={'Chỉnh sửa ' + r.name}
                          >
                            <Pencil size={15} />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="responsive-table people-table">
                    <thead>
                      <tr>
                        <th>NHÂN SỰ</th>
                        <th>ĐƠN VỊ / LIÊN HỆ</th>
                        <th>VAI TRÒ</th>
                        <th>TRẠNG THÁI</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {(rows as Person[]).map((p) => (
                        <tr key={p.id}>
                          <td data-label="Nhân sự">
                            <a
                              className="person-cell"
                              href={'#/people/' + p.id}
                            >
                              <span className="avatar">
                                {p.name
                                  .split(' ')
                                  .slice(-2)
                                  .map((n) => n[0])
                                  .join('')}
                              </span>
                              <span className="record-link">
                                {p.name}
                                <small>{p.id}</small>
                              </span>
                            </a>
                          </td>
                          <td data-label="Đơn vị / liên hệ">
                            <span className="record-link">
                              {p.detail}
                              <small>{p.email || 'Chưa cập nhật email'}</small>
                            </span>
                          </td>
                          <td data-label="Vai trò">
                            <span className="role-tag">{roles[p.role]}</span>
                          </td>
                          <td data-label="Trạng thái">
                            <Status
                              value={p.enabled ? 'Hoạt động' : 'Đã khóa'}
                              good={p.enabled}
                            />
                          </td>
                          <td data-label="Thao tác">
                            <div className="row-actions">
                              <a
                                className="text-link"
                                href={'#/people/' + p.id}
                              >
                                Hồ sơ
                              </a>
                              <button
                                className="text-link"
                                onClick={() => setEditing(p)}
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
              <Empty text="Không có hồ sơ khớp bộ lọc." />
            )}
            <div className="card-foot">
              {roomMode
                ? 'Số tài sản tính từ vị trí hiện tại. Sức chứa không phải lịch đặt phòng.'
                : 'Khóa hồ sơ không xóa lịch sử. Quyền được kiểm tra khi lưu.'}
            </div>
          </section>
        </>
      )}
      {editing && (
        <Dialog
          title={(editing === 'new' ? 'Thêm ' : 'Chỉnh sửa ') + noun}
          close={() => setEditing(null)}
        >
          <DirectoryForm
            kind={kind}
            entry={editing === 'new' ? undefined : editing}
            save={async (entry) => {
              const next = roomMode
                ? saveRoom(
                    db,
                    entry,
                    editing === 'new' ? undefined : editing.id,
                  )
                : savePerson(
                    db,
                    entry as Person,
                    actorId,
                    editing === 'new' ? undefined : editing.id,
                  );
              if (await commit(next, 'Đã lưu hồ sơ.')) setEditing(null);
            }}
          />
        </Dialog>
      )}
    </section>
  );
}
function DirectoryForm({
  kind,
  entry,
  save,
}: {
  kind: 'rooms' | 'people';
  entry?: Room | Person;
  save: (entry: Room | Person) => void | Promise<void>;
}) {
  const [error, setError] = useState('');
  const room = entry as Room | undefined;
  const person = entry as Person | undefined;
  const roomMode = kind === 'rooms';
  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const v = (k: string) => String(f.get(k) || '').trim();
        try {
          await save({
            ...entry,
            ...accountFieldsFromForm(f),
            id: v('id'),
            name: v('name'),
            detail: v('detail'),
            ...(roomMode
              ? {
                  building: v('building'),
                  floor: v('floor'),
                  capacity: v('capacity') ? Number(v('capacity')) : undefined,
                  roomStatus: v('roomStatus') as Room['roomStatus'],
                }
              : {
                  email: v('email'),
                  phone: v('phone'),
                  position: v('position'),
                  role: v('role') as Role,
                  enabled: v('enabled') === 'true',
                }),
          });
        } catch (e) {
          setError((e as Error).message);
        }
      }}
    >
      <p className="form-hint">
        Mã hồ sơ được giữ nguyên sau khi tạo. Các trường * là bắt buộc.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-grid">
        <Field label={(roomMode ? 'Mã phòng' : 'Mã hồ sơ') + ' *'}>
          <input
            name="id"
            defaultValue={entry?.id}
            readOnly={!!entry}
            maxLength={40}
          />
        </Field>
        <Field label={(roomMode ? 'Tên phòng' : 'Họ và tên') + ' *'}>
          <input name="name" defaultValue={entry?.name} maxLength={160} />
        </Field>
        {roomMode ? (
          <>
            <Field label="Tòa nhà">
              <input name="building" defaultValue={room?.building} />
            </Field>
            <Field label="Tầng">
              <input name="floor" defaultValue={room?.floor} />
            </Field>
            <Field label="Sức chứa (chỗ ngồi)">
              <input
                name="capacity"
                type="number"
                min={1}
                max={2000}
                defaultValue={room?.capacity}
              />
            </Field>
            <Field label="Trạng thái phòng">
              <select
                name="roomStatus"
                defaultValue={room?.roomStatus || 'Đang sử dụng'}
              >
                {['Đang sử dụng', 'Bảo trì', 'Ngừng sử dụng'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
          </>
        ) : (
          <>
            <AccountFields person={person} />
            <Field label="Email">
              <input name="email" type="email" defaultValue={person?.email} />
            </Field>
            <Field label="Điện thoại">
              <input name="phone" type="tel" defaultValue={person?.phone} />
            </Field>
            <Field label="Chức vụ">
              <input name="position" defaultValue={person?.position} />
            </Field>
            <Field label="Vai trò">
              <select name="role" defaultValue={person?.role || 'lecturer'}>
                {Object.entries(roles).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Trạng thái hồ sơ">
              <select
                name="enabled"
                defaultValue={String(person?.enabled ?? true)}
              >
                <option value="true">Hoạt động</option>
                <option value="false">Đã khóa</option>
              </select>
            </Field>
          </>
        )}
        <Field label={roomMode ? 'Ghi chú phòng' : 'Đơn vị công tác *'}>
          <input name="detail" defaultValue={entry?.detail} maxLength={500} />
        </Field>
      </div>
      <div className="form-actions">
        <button className="button" type="submit">
          <Check size={16} />
          Lưu hồ sơ
        </button>
      </div>
    </form>
  );
}
