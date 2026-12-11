import { ArrowRight, ChevronLeft, ChevronRight, Wrench } from 'lucide-react';
import { available, assetState } from '../domain/domain';
import type { Asset, Database, Loan } from '../domain/domain';
import {
  AssetIcon,
  Badge,
  Button,
  Empty,
  Heading,
} from '../components/WorkspaceUI';
import { formatDateTime } from '../utils/workspaceFormatting';
import { go } from '../utils/workspaceNavigation';

export default function AssetDetail({
  db,
  id,
  manage,
  edit,
  historyLoans,
}: {
  db: Database;
  id: string;
  manage: boolean;
  edit: (a: Asset) => void;
  historyLoans: Loan[];
}) {
  const a = db.assets.find((a) => a.id === id);
  if (!a) return <Empty text="Không tìm thấy thiết bị." />;
  return (
    <>
      <a href="#/assets" className="back-link">
        <ChevronLeft size={16} /> Danh sách thiết bị
      </a>
      <Heading
        title={a.name}
        description={a.id + ' / Hồ sơ và lịch sử sử dụng tài sản'}
        action={
          manage ? (
            <>
              <Button
                secondary
                onClick={() =>
                  go(
                    db.maintenance?.some(
                      (m) =>
                        m.assetId === a.id &&
                        ['Đã lên lịch', 'Đang xử lý'].includes(m.status),
                    )
                      ? 'maintenance'
                      : 'maintenance?asset=' + encodeURIComponent(a.id),
                  )
                }
              >
                <Wrench size={16} /> Bảo trì thiết bị
              </Button>
              <Button onClick={() => edit(a)}>Chỉnh sửa thông tin</Button>
            </>
          ) : (
            <Button
              secondary
              onClick={() =>
                go('maintenance?asset=' + encodeURIComponent(a.id))
              }
            >
              Gửi yêu cầu bảo trì
            </Button>
          )
        }
      />
      <div className="detail-grid">
        <section className="card padded">
          <AssetIcon category={a.category} />
          <h2>{a.name}</h2>
          <Badge value={assetState(db, a)} />
          <dl>
            {[
              ['Mã tài sản', a.id],
              ['Số lượng', String(a.quantity ?? 1)],
              ['Serial', a.serial],
              ['Loại', a.category],
              ['Vị trí', a.room],
              ['Tình trạng', a.condition],
              [
                'Nhà cung cấp',
                db.suppliers.find((s) => s.id === a.supplier)?.name ||
                  'Chưa cập nhật',
              ],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>
                  {k === 'Loại' && manage ? (
                    <a
                      className="text-link"
                      href={
                        '#/categories/' +
                        db.categories.find((c) => c.name === a.category)?.id
                      }
                    >
                      {v}
                    </a>
                  ) : k === 'Nhà cung cấp' && manage && a.supplier ? (
                    <a className="text-link" href={'#/suppliers/' + a.supplier}>
                      {v}
                    </a>
                  ) : k === 'Vị trí' && manage ? (
                    <a className="text-link" href={'#/rooms/' + a.room}>
                      {v}
                    </a>
                  ) : (
                    v
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <Button
            secondary
            onClick={() => go('loans/new?asset=' + a.id)}
            disabled={!available(db, a.id)}
          >
            Lập yêu cầu mượn <ArrowRight size={16} />
          </Button>
        </section>
        <section className="card padded">
          <h2>Lịch sử mượn / trả</h2>
          {historyLoans
            .filter((l) => l.items.some((i) => i.assetId === a.id))
            .map((l) => (
              <a className="history-row" href={'#/loans/' + l.id} key={l.id}>
                <span className="history-dot" />
                <div>
                  <strong>
                    {l.id} · {l.borrower}
                  </strong>
                  <p>{formatDateTime(l.date)}</p>
                  <Badge value={l.status} />
                </div>
                <ChevronRight size={16} />
              </a>
            ))}
          {!historyLoans.some((l) =>
            l.items.some((i) => i.assetId === a.id),
          ) && <Empty text="Chưa có lịch sử mượn / trả." />}
        </section>
      </div>
    </>
  );
}
