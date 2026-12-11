import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Download,
  Plus,
  Search,
} from 'lucide-react';
import type { Database, Loan } from '../domain/domain';
import { csvCell, isOutstanding, isOverdue } from '../domain/domain';
import { downloadCsv } from '../utils/downloadCsv';
import { Empty, Header, Status } from '../components/UI';
const fmt = (date: string) =>
  new Date(date).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
export default function LoanList({
  loans,
  db,
}: {
  loans: Loan[];
  db: Database;
}) {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const [status, setStatus] = useState(
    params.get('status') === 'pending'
      ? 'Chờ duyệt'
      : params.get('status') === 'late'
        ? 'Quá hạn'
        : '',
  );
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('due');
  const [page, setPage] = useState(1);
  const norm = (s: string) =>
    s
      .toLocaleLowerCase('vi')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  const rows = loans
    .filter(
      (l) =>
        norm(l.id + ' ' + l.borrower + ' ' + l.purpose).includes(norm(q)) &&
        (!status ||
          (status === 'Quá hạn'
            ? isOverdue(l)
            : status === 'Đang mượn'
              ? isOutstanding(l)
              : l.status === status)),
    )
    .sort(
      (a, b) =>
        new Date(sort === 'due' ? a.due : b.date).getTime() -
        new Date(sort === 'due' ? b.due : a.date).getTime(),
    );
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / 8)));
  const pages = Math.max(1, Math.ceil(rows.length / 8));
  const select = (value: string) => {
    setStatus(value);
    setPage(1);
  };
  return (
    <section className="loans-page">
      <Header
        title="Mượn / trả thiết bị"
        eyebrow="VẬN HÀNH / PHIẾU MƯỢN"
        description="Kiểm soát yêu cầu, bàn giao và hoàn trả theo từng tài sản."
        actions={
          <>
            <button
              className="button secondary"
              onClick={() =>
                downloadCsv(
                  'phieu-muon-tra.csv',
                  [
                    [
                      'Mã phiếu',
                      'Người mượn',
                      'Mục đích',
                      'Ngày nhận dự kiến',
                      'Hạn trả',
                      'Trạng thái',
                      'Tài sản chưa trả',
                    ],
                    ...rows.map((l) => [
                      l.id,
                      l.borrower,
                      l.purpose,
                      fmt(l.date),
                      fmt(l.due),
                      l.status,
                      l.items.filter((i) => !i.returnedAt).length,
                    ]),
                  ],
                  csvCell,
                )
              }
            >
              <Download size={16} />
              Xuất CSV
            </button>
            <a className="button" href="#/loans/new">
              <Plus size={17} />
              Tạo phiếu mượn
            </a>
          </>
        }
      />
      <div className="loan-summary">
        {[
          [
            'Chờ duyệt',
            loans.filter((l) => l.status === 'Chờ duyệt').length,
            'Yêu cầu cần kiểm tra',
          ],
          [
            'Đang mượn',
            loans.filter(isOutstanding).length,
            'Bao gồm phiếu trả một phần',
          ],
          [
            'Quá hạn',
            loans.filter((l) => isOverdue(l)).length,
            'Tính theo thời điểm hiện tại',
          ],
        ].map(([label, value, note]) => (
          <button
            key={label}
            onClick={() => select(String(label))}
            className={status === label ? 'selected' : ''}
          >
            <Clock size={21} />
            <span>
              <strong>{String(value).padStart(2, '0')}</strong>
              <small>{label}</small>
              <em>{note}</em>
            </span>
            <ArrowUpRight size={17} />
          </button>
        ))}
      </div>
      <section className="card">
        <div className="table-toolbar">
          <div>
            <h2>
              Danh sách phiếu <span className="count">{rows.length}</span>
            </h2>
            <p>Mở phiếu để duyệt, bàn giao hoặc ghi nhận trả</p>
          </div>
          <div className="filter-inline">
            <label className="search">
              <Search size={17} />
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                aria-label="Tìm phiếu"
                placeholder="Mã phiếu, người mượn…"
              />
            </label>
            <select
              aria-label="Trạng thái phiếu"
              value={status}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">Tất cả trạng thái</option>
              {[
                'Chờ duyệt',
                'Đã duyệt',
                'Đang mượn',
                'Trả một phần',
                'Hoàn tất',
                'Quá hạn',
                'Từ chối',
                'Đã hủy',
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="list-options">
          <span>
            {status || 'Tất cả trạng thái'}
            {status && (
              <button className="text-link" onClick={() => select('')}>
                Bỏ lọc
              </button>
            )}
          </span>
          <label>
            Sắp xếp{' '}
            <select
              aria-label="Sắp xếp phiếu"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="due">Hạn trả gần nhất</option>
              <option value="date">Ngày nhận mới nhất</option>
            </select>
          </label>
        </div>
        {rows.length ? (
          <div className="table-wrap">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>PHIẾU / NGƯỜI MƯỢN</th>
                  <th>THIẾT BỊ</th>
                  <th>HẠN TRẢ</th>
                  <th>TIẾN ĐỘ TRẢ</th>
                  <th>TRẠNG THÁI</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.slice((current - 1) * 8, current * 8).map((l) => (
                  <tr key={l.id}>
                    <td data-label="Phiếu / người mượn">
                      <a
                        className="record-link"
                        aria-label={l.id}
                        href={'#/loans/' + l.id}
                      >
                        {l.id}
                        <small>{l.borrower}</small>
                      </a>
                    </td>
                    <td data-label="Thiết bị">
                      <span className="record-link">
                        {db.assets.find((a) => a.id === l.items[0]?.assetId)
                          ?.name || 'Thiết bị'}
                        <small>{l.items.length} tài sản trong phiếu</small>
                      </span>
                    </td>
                    <td data-label="Hạn trả">
                      <span className={isOverdue(l) ? 'late-text' : ''}>
                        {fmt(l.due)}
                      </span>
                      {isOverdue(l) && (
                        <small className="late-label">Đã quá hạn</small>
                      )}
                    </td>
                    <td data-label="Tiến độ trả">
                      <span>
                        {l.items.filter((i) => i.returnedAt).length}/
                        {l.items.length} đã trả
                      </span>
                      <div className="loan-return-track">
                        <i
                          style={{
                            width:
                              (l.items.filter((i) => i.returnedAt).length /
                                Math.max(1, l.items.length)) *
                                100 +
                              '%',
                          }}
                        />
                      </div>
                    </td>
                    <td data-label="Trạng thái">
                      <Status value={l.status} good={l.status === 'Hoàn tất'} />
                    </td>
                    <td data-label="Thao tác">
                      <a
                        className="text-link"
                        href={'#/loans/' + l.id}
                        aria-label={'Xem ' + l.id}
                      >
                        Mở phiếu <ArrowRight size={14} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty text="Không có phiếu phù hợp." />
        )}
        <div className="table-bottom">
          <span>{rows.length} phiếu khớp bộ lọc</span>
          <div className="pagination">
            <button
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
              aria-label="Trang phiếu trước"
            >
              ‹
            </button>
            <span>
              {current}/{pages}
            </span>
            <button
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
              aria-label="Trang phiếu tiếp"
            >
              ›
            </button>
          </div>
        </div>
      </section>
      <p className="section-note">
        Duyệt yêu cầu chưa giữ chỗ thiết bị. Khả dụng được kiểm tra lại khi bàn
        giao.
      </p>
    </section>
  );
}
export function LoanProgress({ loan }: { loan: Loan }) {
  const states = ['Chờ duyệt', 'Đã duyệt', 'Đang mượn', 'Hoàn tất'];
  const step = loan.status === 'Trả một phần' ? 2 : states.indexOf(loan.status);
  return (
    <div className="loan-progress" aria-label="Tiến trình phiếu">
      {step < 0 ? (
        <Status value={loan.status} good={false} />
      ) : (
        states.map((s, i) => (
          <div key={s} className={i <= step ? 'done' : ''}>
            <span>{i + 1}</span>
            <strong>{s}</strong>
          </div>
        ))
      )}
    </div>
  );
}
