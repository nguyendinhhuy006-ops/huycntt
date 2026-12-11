import { useState } from 'react';
import { BarChart3, Download, Filter, RotateCcw } from 'lucide-react';
import type { Database } from '../domain/domain';
import {
  available,
  assetState,
  csvCell,
  isOutstanding,
  isOverdue,
} from '../domain/domain';
import {
  filterReportLoans,
  reportDate,
  type ReportBasis,
} from '../domain/workspace-domain';
import { downloadCsv } from '../utils/downloadCsv';
import { Empty, Field, Header, Stats, Status } from '../components/UI';
const fmt = (value?: string) =>
  value ? new Date(value).toLocaleString('vi-VN') : '—';
export default function Reports({ db }: { db: Database }) {
  const [tab, setTab] = useState<'assets' | 'loans'>('assets');
  const [room, setRoom] = useState('');
  const [category, setCategory] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [basis, setBasis] = useState<ReportBasis>('planned');
  const assets = db.assets.filter(
    (a) => (!room || a.room === room) && (!category || a.category === category),
  );
  let error = '';
  let loans: Database['loans'] = [];
  try {
    loans = filterReportLoans(db, { room, category, from, to, basis });
  } catch (e) {
    error = (e as Error).message;
  }
  const dateTitle =
    basis === 'planned'
      ? 'Ngày nhận dự kiến'
      : basis === 'handover'
        ? 'Ngày bàn giao'
        : 'Ngày trả cuối';
  function exportData() {
    const rows: unknown[][] =
      tab === 'assets'
        ? [
            [
              'Mã tài sản',
              'Tên',
              'Loại',
              'Phòng hiện tại',
              'Tình trạng',
              'Sử dụng',
            ],
            ...assets.map((a) => [
              a.id,
              a.name,
              a.category,
              a.room,
              a.condition,
              assetState(db, a),
            ]),
          ]
        : [
            [
              'Mã phiếu',
              'Người mượn',
              'Mục đích',
              dateTitle,
              'Hạn trả',
              'Trạng thái',
              'Số tài sản',
              'Quá hạn hiện tại',
            ],
            ...loans.map((l) => [
              l.id,
              l.borrower,
              l.purpose,
              fmt(reportDate(l, basis)),
              fmt(l.due),
              l.status,
              l.items.length,
              isOverdue(l) ? 'Có' : 'Không',
            ]),
          ];
    downloadCsv(
      tab === 'assets' ? 'bao-cao-tai-san.csv' : 'bao-cao-muon-tra.csv',
      rows,
      csvCell,
    );
  }
  return (
    <section className="reports-page">
      <Header
        title="Thống kê & báo cáo"
        eyebrow="DỮ LIỆU / BÁO CÁO QUẢN LÝ"
        description="Chọn phạm vi, đối chiếu số liệu và xuất báo cáo phục vụ công việc."
        actions={
          <button
            className="button"
            disabled={!!error && tab === 'loans'}
            onClick={exportData}
          >
            <Download size={17} />
            Xuất CSV theo bộ lọc
          </button>
        }
      />
      <div className="workspace-tabs" role="group" aria-label="Nhóm báo cáo">
        <button
          aria-pressed={tab === 'assets'}
          onClick={() => setTab('assets')}
        >
          Tài sản hiện tại
        </button>
        <button aria-pressed={tab === 'loans'} onClick={() => setTab('loans')}>
          Hoạt động mượn / trả
        </button>
      </div>
      <section className="card report-filter-card">
        <div className="card-title">
          <h2>
            <Filter size={17} />
            Phạm vi báo cáo
          </h2>
          <button
            className="text-link"
            onClick={() => {
              setRoom('');
              setCategory('');
              setFrom('');
              setTo('');
            }}
          >
            <RotateCcw size={14} />
            Đặt lại
          </button>
        </div>
        <div className="report-filter-grid">
          <Field label="Phòng học">
            <select
              aria-label="Báo cáo theo phòng"
              value={room}
              onChange={(e) => setRoom(e.target.value)}
            >
              <option value="">Tất cả phòng</option>
              {db.rooms.map((r) => (
                <option value={r.id} key={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Loại thiết bị">
            <select
              aria-label="Báo cáo theo loại"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Tất cả loại</option>
              {db.categories.map((c) => (
                <option key={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          {tab === 'loans' && (
            <>
              <Field label="Mốc thống kê">
                <select
                  value={basis}
                  aria-label="Mốc thống kê"
                  onChange={(e) => setBasis(e.target.value as ReportBasis)}
                >
                  <option value="planned">Ngày nhận dự kiến</option>
                  <option value="handover">Ngày bàn giao thực tế</option>
                  <option value="returned">
                    Ngày trả cuối (phiếu hoàn tất)
                  </option>
                </select>
              </Field>
              <Field label="Từ ngày">
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </Field>
              <Field label="Đến ngày">
                <input
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </Field>
            </>
          )}
        </div>
        <div className="card-foot">
          {tab === 'assets'
            ? 'Tài sản và tình trạng tại thời điểm hiện tại, không phải tồn kho trong quá khứ.'
            : 'Lọc phiếu có ít nhất một tài sản khớp loại và vị trí hiện tại; không phải vị trí lịch sử tại ngày mượn.'}
        </div>
      </section>
      {tab === 'loans' && error ? (
        <p role="alert" className="form-error">
          {error}
        </p>
      ) : (
        <>
          <Stats
            items={
              tab === 'assets'
                ? [
                    {
                      label: 'Tài sản trong bộ lọc',
                      value: assets.length,
                      note: 'Mỗi mã tương ứng một tài sản',
                    },
                    {
                      label: 'Sẵn sàng',
                      value: assets.filter((a) => available(db, a.id)).length,
                      note: 'Tốt và chưa được mượn',
                    },
                    {
                      label: 'Đang mượn',
                      value: assets.filter(
                        (a) => assetState(db, a) === 'Đang mượn',
                      ).length,
                      note: 'Chưa được hoàn trả',
                    },
                    {
                      label: 'Cần kiểm tra',
                      value: assets.filter((a) => a.condition !== 'Tốt').length,
                      note: 'Hỏng hoặc đang bảo trì',
                    },
                  ]
                : [
                    {
                      label: 'Phiếu trong bộ lọc',
                      value: loans.length,
                      note: 'Theo mốc thời gian đã chọn',
                    },
                    {
                      label: 'Tổng lượt tài sản',
                      value: loans.reduce((n, l) => n + l.items.length, 0),
                      note: 'Một tài sản có thể có nhiều lượt',
                    },
                    {
                      label: 'Phiếu đã hoàn tất',
                      value: loans.filter((l) => l.status === 'Hoàn tất')
                        .length,
                      note: 'Trạng thái hiện tại của phiếu',
                    },
                    {
                      label: 'Phiếu đang quá hạn',
                      value: loans.filter((l) => isOverdue(l)).length,
                      note: 'Đánh giá tại thời điểm hiện tại',
                    },
                  ]
            }
          />
          <div className="detail-grid">
            <section className="card padded">
              <h2>
                <BarChart3 size={18} />{' '}
                {tab === 'assets'
                  ? 'Phân bổ theo loại thiết bị'
                  : 'Phiếu theo trạng thái hiện tại'}
              </h2>
              <div className="report-bars">
                {(tab === 'assets'
                  ? db.categories.map((c) => ({
                      label: c.name,
                      value: assets.filter((a) => a.category === c.name).length,
                    }))
                  : [
                      'Chờ duyệt',
                      'Đã duyệt',
                      'Đang mượn',
                      'Trả một phần',
                      'Hoàn tất',
                      'Từ chối',
                      'Đã hủy',
                    ].map((label) => ({
                      label,
                      value: loans.filter((l) => l.status === label).length,
                    }))
                ).map((r) => (
                  <div className="category-line" key={r.label}>
                    <div>
                      <span>{r.label}</span>
                      <strong>{r.value}</strong>
                    </div>
                    <div className="track">
                      <span
                        style={{
                          width:
                            (r.value /
                              Math.max(
                                1,
                                tab === 'assets' ? assets.length : loans.length,
                              )) *
                              100 +
                            '%',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="card padded">
              <h2>Ghi chú đọc báo cáo</h2>
              <div className="report-explanation">
                <span className="report-annotation">01</span>
                <div>
                  <h3>
                    {tab === 'assets'
                      ? 'Số tài sản không phải số lượt mượn'
                      : 'Mốc thời gian quyết định kết quả'}
                  </h3>
                  <p>
                    {tab === 'assets'
                      ? 'Tài sản được đếm một lần theo mã, dù đã được mượn nhiều lần.'
                      : 'Phiếu chưa bàn giao không xuất hiện khi lọc theo ngày bàn giao. Phiếu chưa hoàn tất không xuất hiện theo ngày trả cuối.'}
                  </p>
                </div>
              </div>
              <div className="report-explanation">
                <span className="report-annotation">02</span>
                <div>
                  <h3>Xuất đúng phạm vi đang xem</h3>
                  <p>
                    File CSV sử dụng cùng bộ lọc với bảng. Mở bằng Excel để tiếp
                    tục xử lý dữ liệu.
                  </p>
                </div>
              </div>
              <div className="report-explanation">
                <span className="report-annotation">03</span>
                <div>
                  <h3>Dữ liệu mẫu trong trình duyệt</h3>
                  <p>
                    Đây là báo cáo từ dữ liệu demo bạn đang thao tác; chưa có
                    kết nối dữ liệu từ máy chủ.
                  </p>
                </div>
              </div>
            </section>
          </div>
          <section className="card report-data">
            <div className="card-title">
              <div>
                <h2>
                  {tab === 'assets'
                    ? 'Chi tiết tài sản'
                    : 'Chi tiết phiếu mượn'}{' '}
                  <span className="count">
                    {tab === 'assets' ? assets.length : loans.length}
                  </span>
                </h2>
                <p>
                  {tab === 'assets'
                    ? 'Bấm mã tài sản để mở hồ sơ'
                    : dateTitle +
                      ' · Đếm toàn bộ tài sản của phiếu khớp bộ lọc'}
                </p>
              </div>
            </div>
            {(tab === 'assets' ? assets.length : loans.length) ? (
              <div className="table-wrap">
                <table className="responsive-table">
                  <thead>
                    <tr>
                      {(tab === 'assets'
                        ? ['MÃ', 'THIẾT BỊ', 'PHÒNG', 'TÌNH TRẠNG', 'SỬ DỤNG']
                        : [
                            'PHIẾU',
                            'NGƯỜI MƯỢN',
                            dateTitle.toUpperCase(),
                            'TÀI SẢN',
                            'TRẠNG THÁI',
                          ]
                      ).map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tab === 'assets'
                      ? assets.map((a) => (
                          <tr key={a.id}>
                            <td data-label="Mã">
                              <a
                                className="text-link"
                                href={'#/assets/' + a.id}
                              >
                                {a.id}
                              </a>
                            </td>
                            <td data-label="Thiết bị">{a.name}</td>
                            <td data-label="Phòng">{a.room}</td>
                            <td data-label="Tình trạng">{a.condition}</td>
                            <td data-label="Sử dụng">
                              <Status
                                value={assetState(db, a)}
                                good={available(db, a.id)}
                              />
                            </td>
                          </tr>
                        ))
                      : loans.map((l) => (
                          <tr key={l.id}>
                            <td data-label="Phiếu">
                              <a className="text-link" href={'#/loans/' + l.id}>
                                {l.id}
                              </a>
                            </td>
                            <td data-label="Người mượn">{l.borrower}</td>
                            <td data-label={dateTitle}>
                              {fmt(reportDate(l, basis))}
                            </td>
                            <td data-label="Tài sản">{l.items.length}</td>
                            <td data-label="Trạng thái">
                              <Status
                                value={l.status}
                                good={!isOutstanding(l)}
                              />
                            </td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty text="Không có dữ liệu trong phạm vi đã chọn." />
            )}
          </section>
        </>
      )}
    </section>
  );
}
