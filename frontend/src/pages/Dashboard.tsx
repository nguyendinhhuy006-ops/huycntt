import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Clock,
  Monitor,
  Plus,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { availableQuantity, isOutstanding, isOverdue } from '../domain/domain';
import type { Database } from '../domain/domain';
import { Button, Heading } from '../components/WorkspaceUI';
import { go } from '../utils/workspaceNavigation';
import { RecentLoanTable } from './LoanWorkspace';

export default function Dashboard({
  db,
  onAdd,
}: {
  db: Database;
  onAdd: () => void;
}) {
  const total = db.assets.reduce((n, a) => n + (a.quantity ?? 1), 0);
  const ready = db.assets.reduce((n, a) => n + availableQuantity(db, a.id), 0);
  const busy = db.loans
    .filter(isOutstanding)
    .reduce((n, l) => n + l.items.filter((i) => !i.returnedAt).length, 0);
  const broken = db.assets
    .filter((a) => a.condition !== 'Tốt')
    .reduce((n, a) => n + (a.quantity ?? 1), 0);
  const pending = db.loans.filter((l) => l.status === 'Chờ duyệt').length;
  const late = db.loans.filter((l) => isOverdue(l)).length;
  return (
    <>
      <div className="date-line">
        {new Intl.DateTimeFormat('vi-VN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).format(new Date())}
      </div>
      <Heading
        title="Một ngày vận hành hiệu quả"
        description="Mọi thiết bị, mọi phòng học. Tất cả trong tầm tay bạn."
        action={
          <>
            <Button secondary onClick={() => go('reports')}>
              <BarChart3 size={16} /> Xem báo cáo
            </Button>
            <Button onClick={onAdd}>
              <Plus size={18} /> Thêm thiết bị
            </Button>
          </>
        }
      />
      <div className="stats-grid">
        {[
          {
            label: 'Tổng thiết bị',
            value: total,
            note: `Trong ${db.rooms.filter((r) => r.id !== 'KHO').length} phòng học và kho`,
            icon: Monitor,
            tone: 'teal',
          },
          {
            label: 'Sẵn sàng sử dụng',
            value: ready,
            note: `${Math.round((ready / Math.max(1, total)) * 100)}% tổng tài sản`,
            icon: CheckCircle2,
            tone: 'green',
          },
          {
            label: 'Đang được mượn',
            value: busy,
            note: `${db.loans.filter(isOutstanding).length} phiếu đang hoạt động`,
            icon: ArrowLeftRight,
            tone: 'blue',
          },
          {
            label: 'Cần kiểm tra',
            value: broken,
            note: 'Thiết bị hỏng hoặc đang bảo trì',
            icon: Wrench,
            tone: 'orange',
          },
        ].map((s) => (
          <a
            href={
              s.label === 'Tổng thiết bị'
                ? '#/assets'
                : s.label === 'Sẵn sàng sử dụng'
                  ? '#/assets?state=ready'
                  : s.label === 'Đang được mượn'
                    ? '#/assets?state=busy'
                    : '#/assets?state=repair'
            }
            className="stat-card actionable-stat"
            key={s.label}
          >
            <div className="stat-top">
              <span>{s.label}</span>
              <span className={'stat-icon tone-' + s.tone}>
                <s.icon size={19} />
              </span>
            </div>
            <strong className="stat-number">
              {String(s.value).padStart(2, '0')}
            </strong>
            <div className="stat-note">{s.note}</div>
          </a>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="card distribution">
          <div className="card-title">
            <div>
              <h2>Phân bổ tài sản</h2>
              <p>Vòng: trạng thái sử dụng · Thanh: số lượng theo loại</p>
            </div>
            <a href="#/assets" className="text-link">
              Xem thiết bị <ArrowUpRight size={15} />
            </a>
          </div>
          <div className="distribution-body">
            <div
              className="ring"
              style={{
                background: `conic-gradient(var(--brand) 0 ${(ready / Math.max(1, total)) * 100}%, #95b9dc ${(ready / Math.max(1, total)) * 100}% ${((ready + busy) / Math.max(1, total)) * 100}%, #efba80 ${((ready + busy) / total) * 100}% 100%)`,
              }}
            >
              <div>
                <strong>{total}</strong>
                <span>tài sản</span>
              </div>
            </div>
            <div className="category-bars">
              {db.categories.map((c, i) => {
                const count = db.assets
                  .filter((a) => a.category === c.name)
                  .reduce((n, a) => n + (a.quantity ?? 1), 0);
                return (
                  <div className="category-line" key={c.id}>
                    <div>
                      <span>
                        <i
                          style={{
                            background: [
                              'var(--brand)',
                              '#95b9dc',
                              '#e9b87d',
                              '#a5a0cf',
                              '#b9c8cc',
                            ][i % 5],
                          }}
                        />
                        {c.name}
                      </span>
                      <strong>{count.toString().padStart(2, '0')}</strong>
                    </div>
                    <div className="track">
                      <span
                        style={{
                          width: (count / Math.max(1, total)) * 100 + '%',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="dashboard-state-key">
            <span>
              <i />
              Sẵn sàng: {ready}
            </span>
            <span>
              <i />
              Đang mượn: {busy}
            </span>
            <span>
              <i />
              Khác: {total - ready - busy}
            </span>
          </div>
          <div className="card-foot">
            <span className="live-dot" /> Số liệu được cập nhật từ dữ liệu hiện
            tại
          </div>
        </section>
        <section className="card priorities">
          <div className="card-title">
            <div>
              <h2>Cần chú ý hôm nay</h2>
              <p>Một vài việc đang đợi bạn</p>
            </div>
            <span className="tiny-icon">
              <Clock size={19} />
            </span>
          </div>
          <a href="#/loans?status=pending" className="priority-row">
            <span className="priority-icon tone-amber">
              <Clock size={19} />
            </span>
            <div>
              <strong>{pending} yêu cầu chờ duyệt</strong>
              <small>Kiểm tra và xác nhận yêu cầu mượn</small>
            </div>
            <ChevronRight size={17} />
          </a>
          <a href="#/loans?status=late" className="priority-row">
            <span className="priority-icon tone-red">
              <AlertCircle size={19} />
            </span>
            <div>
              <strong>{late} phiếu đã quá hạn</strong>
              <small>Liên hệ người mượn để hoàn trả</small>
            </div>
            <ChevronRight size={17} />
          </a>
          <a href="#/maintenance" className="priority-row">
            <span className="priority-icon tone-blue">
              <Wrench size={19} />
            </span>
            <div>
              <strong>{broken} thiết bị cần kiểm tra</strong>
              <small>Theo dõi tình trạng và bảo trì</small>
            </div>
            <ChevronRight size={17} />
          </a>
          <div className="assistant-tip">
            <Sparkles size={19} />
            <div>
              <strong>Cần một người hỗ trợ?</strong>
              <p>Hỏi trợ lý để tìm nhanh thiết bị phù hợp.</p>
            </div>
            <a href="#/assistant" aria-label="Mở trợ lý AI">
              <ArrowRight size={19} />
            </a>
          </div>
        </section>
      </div>
      <section className="card">
        <div className="card-title">
          <div>
            <h2>Mượn / trả gần đây</h2>
            <p>Theo dõi những yêu cầu và hoạt động mới nhất</p>
          </div>
          <a className="text-link" href="#/loans">
            Xem tất cả <ArrowRight size={15} />
          </a>
        </div>
        <RecentLoanTable loans={db.loans.slice(0, 4)} db={db} />
      </section>
    </>
  );
}
