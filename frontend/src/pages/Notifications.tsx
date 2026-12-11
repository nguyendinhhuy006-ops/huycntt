import { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import type { Database } from '../domain/domain';
import { markNotificationsRead } from '../domain/notification-domain';
import { Empty, Header, Stats } from '../components/UI';

export default function Notifications({
  db,
  actorId,
  commit,
}: {
  db: Database;
  actorId: string;
  commit: (db: Database, message: string) => Promise<boolean>;
}) {
  const [filter, setFilter] = useState('all'),
    [category, setCategory] = useState(''),
    [q, setQ] = useState(''),
    [page, setPage] = useState(1);
  const own = (db.notifications || [])
    .filter((n) => n.recipientId === actorId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unread = own.filter((n) => !n.readAt).length;
  const rows = own.filter(
    (n) =>
      (filter !== 'unread' || !n.readAt) &&
      (!category || n.category === category) &&
      [n.title, n.message]
        .join(' ')
        .toLocaleLowerCase('vi')
        .includes(q.toLocaleLowerCase('vi')),
  );
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / 10)));
  async function read(ids?: string[], href?: string) {
    try {
      if (
        (await commit(
          markNotificationsRead(db, actorId, ids),
          'Đã đánh dấu thông báo đã đọc.',
        )) &&
        href
      )
        location.hash = '/' + href;
    } catch {}
  }
  return (
    <>
      <Header
        title="Thông báo"
        eyebrow="HỘP THƯ / CỦA BẠN"
        description="Theo dõi phân công bảo trì, tiến độ sửa chữa và cập nhật phiếu mượn liên quan đến bạn."
        actions={
          <button className="button" disabled={!unread} onClick={() => read()}>
            <CheckCheck size={17} /> Đánh dấu tất cả đã đọc
          </button>
        }
      />
      <Stats
        items={[
          { label: 'Chưa đọc', value: unread, note: 'Thông báo cần bạn xem' },
          {
            label: 'Bảo trì / sửa chữa',
            value: own.filter((n) => n.category === 'maintenance').length,
            note: 'Giao việc, chuyển đơn vị và kết quả',
          },
          {
            label: 'Mượn / trả',
            value: own.filter((n) => n.category === 'loan').length,
            note: 'Yêu cầu và cập nhật trạng thái',
          },
        ]}
      />
      <section className="card">
        <div className="table-toolbar">
          <h2>Hộp thông báo</h2>
          <div className="workspace-tabs">
            <button
              aria-pressed={filter === 'all'}
              onClick={() => {
                setFilter('all');
                setPage(1);
              }}
            >
              Tất cả
            </button>
            <button
              aria-pressed={filter === 'unread'}
              onClick={() => {
                setFilter('unread');
                setPage(1);
              }}
            >
              Chưa đọc ({unread})
            </button>
          </div>
        </div>
        <div className="filters">
          <label className="search">
            <input
              aria-label="Tìm thông báo"
              placeholder="Tìm theo nội dung, mã phiếu…"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <select
            aria-label="Loại thông báo"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả loại</option>
            <option value="maintenance">Bảo trì / sửa chữa</option>
            <option value="loan">Mượn / trả</option>
            <option value="system">Thông báo chung</option>
          </select>
        </div>
        {!rows.length ? (
          <Empty text="Chưa có thông báo phù hợp." />
        ) : (
          <div className="notification-list">
            {rows.slice((current - 1) * 10, current * 10).map((n) => (
              <article
                key={n.id}
                className={'notification-row ' + (!n.readAt ? 'unread' : '')}
              >
                <span className="notification-icon">
                  <Bell size={19} />
                </span>
                <div>
                  <span
                    className={
                      'badge ' +
                      (n.category === 'maintenance' ? 'blue' : 'green')
                    }
                  >
                    {n.category === 'system'
                      ? 'Thông báo chung'
                      : n.category === 'maintenance'
                        ? 'Bảo trì'
                        : 'Mượn / trả'}
                  </span>
                  <h3>{n.title}</h3>
                  <p>{n.message}</p>
                  <small>
                    {new Date(n.createdAt).toLocaleString('vi-VN')} ·{' '}
                    {n.readAt ? 'Đã đọc' : 'Chưa đọc'}
                  </small>
                  <div className="notification-actions">
                    <button
                      className="text-link"
                      onClick={() => read([n.id], n.href)}
                    >
                      {n.category === 'system'
                        ? 'Xem thông báo'
                        : 'Mở phiếu liên quan'}
                    </button>
                    {!n.readAt && (
                      <button
                        className="text-link"
                        onClick={() => read([n.id])}
                      >
                        Đánh dấu đã đọc
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="table-bottom">
          <span>
            {rows.length} thông báo · Trang {current}
          </span>
          <div className="pagination">
            <button
              aria-label="Trang thông báo trước"
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              ‹
            </button>
            <button
              aria-label="Trang thông báo sau"
              disabled={current * 10 >= rows.length}
              onClick={() => setPage(current + 1)}
            >
              ›
            </button>
          </div>
        </div>
      </section>
      <p className="section-note">
        Thông báo và trạng thái đọc được lưu riêng theo tài khoản. Chưa gửi
        email hoặc thông báo ra hệ thống đơn vị sửa chữa.
      </p>
    </>
  );
}
