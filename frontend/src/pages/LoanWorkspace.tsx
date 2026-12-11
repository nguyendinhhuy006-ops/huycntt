import { useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
  Send,
} from 'lucide-react';
import {
  available,
  createLoan,
  isOutstanding,
  isOverdue,
  type transition,
} from '../domain/domain';
import type { Condition, Database, Loan, Role } from '../domain/domain';
import {
  AssetIcon,
  Badge,
  Button,
  Empty,
  Heading,
} from '../components/WorkspaceUI';
import { Field } from '../components/UI';
import {
  formatDateTime,
  normalizeSearch,
  toLocalDateTimeInput,
} from '../utils/workspaceFormatting';
import { go, readRouteFilters } from '../utils/workspaceNavigation';
import { LoanProgress } from './LoanList';

export function RecentLoanTable({
  loans,
  db,
}: {
  loans: Loan[];
  db: Database;
}) {
  return loans.length ? (
    <div className="table-wrap">
      <table className="responsive-table">
        <thead>
          <tr>
            <th>MÃ PHIẾU</th>
            <th>NGƯỜI MƯỢN</th>
            <th>THIẾT BỊ</th>
            <th>HẠN TRẢ</th>
            <th>TRẠNG THÁI</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {loans.map((l) => (
            <tr key={l.id}>
              <td data-label="Mã phiếu">
                <a className="mono table-link" href={'#/loans/' + l.id}>
                  {l.id}
                </a>
              </td>
              <td data-label="Người mượn">
                <div className="person-cell">
                  <span className="avatar tiny">
                    {l.borrower
                      .split(' ')
                      .slice(-2)
                      .map((n) => n[0])
                      .join('')}
                  </span>
                  <strong>{l.borrower}</strong>
                </div>
              </td>
              <td data-label="Thiết bị">
                <span>
                  {db.assets.find((a) => a.id === l.items[0]?.assetId)?.name ||
                    'Thiết bị'}
                  {l.items.length > 1 && (
                    <small className="more-items"> +{l.items.length - 1}</small>
                  )}
                </span>
              </td>
              <td data-label="Hạn trả">
                <span className={isOverdue(l) ? 'late-text' : ''}>
                  {formatDateTime(l.due)}
                </span>
              </td>
              <td data-label="Trạng thái">
                <Badge value={l.status} />
                {isOverdue(l) && <span className="late-label">Quá hạn</span>}
              </td>
              <td data-label="Thao tác">
                <a href={'#/loans/' + l.id} aria-label={'Xem ' + l.id}>
                  <ChevronRight size={17} />
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty />
  );
}
export function LoanDetail({
  loan,
  db,
  manage,
  run,
  onReturn,
}: {
  loan?: Loan;
  db: Database;
  manage: boolean;
  run: (l: Loan, a: Parameters<typeof transition>[2]) => unknown;
  onReturn: (l: Loan) => void;
}) {
  if (!loan)
    return <Empty text="Không tìm thấy phiếu trong phạm vi quyền của bạn." />;
  return (
    <>
      <a href="#/loans" className="back-link">
        <ChevronLeft size={16} /> Danh sách mượn / trả
      </a>
      <Heading
        title={'Phiếu mượn ' + loan.id}
        description={loan.borrower + ' · ' + loan.purpose}
      />
      <LoanProgress loan={loan} />
      <section className="card padded">
        <button
          className="text-link print-action"
          onClick={() => window.print()}
        >
          In phiếu / Lưu PDF
        </button>
        <div className="loan-detail-top">
          <div>
            <Badge value={loan.status} />
            {isOverdue(loan) && <Badge value="Quá hạn" />}
          </div>
          <div className="heading-actions">
            {manage && loan.status === 'Chờ duyệt' && (
              <>
                <Button secondary onClick={() => run(loan, 'reject')}>
                  Từ chối
                </Button>
                <Button onClick={() => run(loan, 'approve')}>
                  Duyệt yêu cầu
                </Button>
              </>
            )}
            {manage && loan.status === 'Đã duyệt' && (
              <Button onClick={() => run(loan, 'handover')}>
                Xác nhận bàn giao
              </Button>
            )}
            {manage && isOutstanding(loan) && (
              <Button onClick={() => onReturn(loan)}>Ghi nhận trả</Button>
            )}
            {['Chờ duyệt', 'Đã duyệt'].includes(loan.status) && (
              <Button
                secondary
                onClick={() => {
                  if (confirm('Hủy phiếu ' + loan.id + '?'))
                    run(loan, 'cancel');
                }}
              >
                Hủy phiếu
              </Button>
            )}
          </div>
        </div>
        <dl className="loan-dl">
          <div>
            <dt>Người mượn</dt>
            <dd>{loan.borrower}</dd>
          </div>
          <div>
            <dt>Thời gian nhận dự kiến</dt>
            <dd>{formatDateTime(loan.date)}</dd>
          </div>
          <div>
            <dt>Hạn trả</dt>
            <dd>{formatDateTime(loan.due)}</dd>
          </div>
        </dl>
        <div className="table-wrap">
          <table className="responsive-table">
            <thead>
              <tr>
                <th>TÀI SẢN</th>
                <th>PHÒNG</th>
                <th>HOÀN TRẢ</th>
                <th>TÌNH TRẠNG KHI TRẢ</th>
              </tr>
            </thead>
            <tbody>
              {loan.items.map((i) => {
                const a = db.assets.find((a) => a.id === i.assetId);
                return (
                  <tr key={i.assetId}>
                    <td data-label="Tài sản">
                      <a className="table-link" href={'#/assets/' + i.assetId}>
                        {i.assetId} · {a?.name}
                      </a>
                    </td>
                    <td data-label="Phòng">{a?.room}</td>
                    <td data-label="Hoàn trả">
                      {i.returnedAt ? formatDateTime(i.returnedAt) : 'Chưa trả'}
                    </td>
                    <td data-label="Tình trạng khi trả">
                      {i.condition || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="form-hint">
          Khả dụng được kiểm tra lại khi bàn giao. Phê duyệt chưa giữ chỗ thiết
          bị.
        </p>
      </section>
    </>
  );
}
export function LoanForm({
  db,
  role,
  actorId,
  commit,
  notify,
}: {
  db: Database;
  role: Role;
  actorId: string;
  commit: (d: Database, m: string) => Promise<boolean>;
  notify: (s: string) => void;
}) {
  const params = readRouteFilters();
  const [selected, setSelected] = useState<string[]>([
    ...new Set(
      (params.get('assets') || params.get('asset') || '')
        .split(',')
        .filter((id) => available(db, id)),
    ),
  ]);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const today = toLocalDateTimeInput(new Date());
  const due = toLocalDateTimeInput(new Date(Date.now() + 8 * 3600000));
  const assets = db.assets.filter(
    (a) =>
      available(db, a.id) &&
      normalizeSearch(a.name + ' ' + a.id).includes(normalizeSearch(q)),
  );
  return (
    <>
      <a href="#/loans" className="back-link">
        <ChevronLeft size={16} /> Danh sách mượn / trả
      </a>
      <Heading
        title="Tạo phiếu mượn"
        description="Chọn tài sản phù hợp và gửi yêu cầu tới nhân viên quản lý."
      />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const person = db.people.find((p) => p.id === f.get('borrower'));
          if (!person) return;
          try {
            const next = createLoan(
              db,
              {
                borrowerId: person.id,
                borrower: person.name,
                purpose: String(f.get('purpose')),
                date: String(f.get('date')),
                due: String(f.get('due')),
                items: selected.map((assetId) => ({ assetId })),
              },
              actorId,
            );
            if (await commit(next, 'Đã gửi yêu cầu mượn.'))
              go('loans/' + next.loans[0].id);
          } catch (e) {
            setError((e as Error).message);
            notify((e as Error).message);
          }
        }}
      >
        <section className="card padded">
          <h2>Thông tin yêu cầu</h2>
          <div className="form-grid">
            <Field label="Người mượn *">
              <select name="borrower" defaultValue={actorId}>
                {db.people
                  .filter(
                    (p) =>
                      p.enabled && (role !== 'lecturer' || p.id === actorId),
                  )
                  .map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name} · {p.detail}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Mục đích sử dụng *">
              <input
                name="purpose"
                required
                placeholder="Ví dụ: Giảng dạy môn Lập trình web"
              />
            </Field>
            <Field label="Thời gian nhận *">
              <input
                type="datetime-local"
                name="date"
                required
                defaultValue={today}
              />
            </Field>
            <Field label="Hạn trả *">
              <input
                type="datetime-local"
                name="due"
                required
                defaultValue={due}
              />
            </Field>
          </div>
        </section>
        <section className="card asset-picker">
          <div className="card-title">
            <div>
              <h2>
                Chọn thiết bị{' '}
                <span className="count">{selected.length} đã chọn</span>
              </h2>
              <p>
                Mỗi mã được chọn tương ứng mượn 1 đơn vị; chỉ hiển thị thiết bị
                còn khả dụng
              </p>
            </div>
            <label className="search">
              <Search size={17} />
              <input
                aria-label="Tìm thiết bị để mượn"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Tìm tên hoặc mã…"
              />
            </label>
          </div>
          <div className="picker-grid">
            {assets.map((a) => (
              <label
                key={a.id}
                className={
                  'picker-item ' + (selected.includes(a.id) ? 'selected' : '')
                }
              >
                <input
                  type="checkbox"
                  checked={selected.includes(a.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, a.id]
                        : selected.filter((id) => id !== a.id),
                    )
                  }
                />
                <AssetIcon category={a.category} />
                <span>
                  <strong>{a.name}</strong>
                  <small>
                    {a.id} · {a.room}
                  </small>
                </span>
              </label>
            ))}
          </div>
          {!assets.length && <Empty />}
        </section>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="selection-summary">
          <CheckCircle2 size={18} />
          <span>
            {selected.length} tài sản đã chọn. Kiểm tra thời gian nhận và hạn
            trả trước khi gửi.
          </span>
        </div>
        <div className="form-actions">
          <Button
            secondary
            onClick={() => {
              if (
                !selected.length ||
                confirm('Rời biểu mẫu và bỏ lựa chọn đang nhập?')
              )
                go('loans');
            }}
          >
            Hủy
          </Button>
          <button type="submit" className="button">
            <Send size={16} /> Gửi yêu cầu
          </button>
        </div>
      </form>
    </>
  );
}
export function ReturnForm({
  loan,
  db,
  save,
}: {
  loan: Loan;
  db: Database;
  save: (
    v: { assetId: string; condition: Condition }[],
  ) => void | Promise<void>;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        await save(
          selected.map((assetId) => ({
            assetId,
            condition: String(f.get(assetId)) as Condition,
          })),
        );
      }}
    >
      <p className="form-hint">
        Chọn tài sản thực nhận. Có thể trả một phần; thiết bị hỏng sẽ không trở
        lại trạng thái sẵn sàng. Thiết bị quản lý theo số lượng dùng chung tình
        trạng cho cả mã: trả hỏng sẽ tạm chặn mã đó để kiểm tra.
      </p>
      {loan.items
        .filter((i) => !i.returnedAt)
        .map((i) => (
          <div className="return-row" key={i.assetId}>
            <label>
              <input
                type="checkbox"
                checked={selected.includes(i.assetId)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, i.assetId]
                      : selected.filter((id) => id !== i.assetId),
                  )
                }
              />
              <span>
                <strong>
                  {db.assets.find((a) => a.id === i.assetId)?.name}
                </strong>
                <small>{i.assetId}</small>
              </span>
            </label>
            <select name={i.assetId} aria-label={'Tình trạng ' + i.assetId}>
              {['Tốt', 'Hỏng', 'Bảo trì'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
        ))}
      <div className="form-actions">
        <button className="button" type="submit" disabled={!selected.length}>
          <CheckCircle2 size={17} /> Xác nhận trả {selected.length} thiết bị
        </button>
      </div>
    </form>
  );
}
