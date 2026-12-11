import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { Database, Room } from '../domain/domain';
import { isOutstanding } from '../domain/domain';
import { Dialog, Field } from './UI';

export default function RoomAssets({
  db,
  room,
  commit,
  onCreate,
}: {
  db: Database;
  room: Room;
  commit: (db: Database, message: string) => Promise<boolean>;
  onCreate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [assetId, setAssetId] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const candidates = db.assets.filter((a) => a.active && a.room !== room.id);
  const asset = candidates.find((a) => a.id === assetId);
  const held =
    !!asset &&
    db.loans.some(
      (l) =>
        isOutstanding(l) &&
        l.items.some((i) => i.assetId === asset.id && !i.returnedAt),
    );
  const unavailable = room.roomStatus === 'Ngừng sử dụng';
  return (
    <>
      <button
        className="button"
        disabled={unavailable}
        title={unavailable ? 'Phòng đã ngừng sử dụng' : undefined}
        onClick={() => {
          setOpen(true);
          setError('');
          setAssetId('');
        }}
      >
        <Plus size={16} />
        Thêm thiết bị
      </button>
      {open && (
        <Dialog
          title={'Thêm thiết bị vào ' + room.name}
          close={() => {
            if (!saving) setOpen(false);
          }}
        >
          <p className="form-hint">
            Chọn thiết bị đã có để chuyển vào phòng này. Toàn bộ số lượng của mã
            thiết bị sẽ được chuyển cùng nhau.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              if (!asset) {
                setError('Vui lòng chọn thiết bị.');
                return;
              }
              if (unavailable) {
                setError('Phòng đã ngừng sử dụng.');
                return;
              }
              if (held) {
                setError('Cần nhận trả thiết bị trước khi chuyển phòng.');
                return;
              }
              setSaving(true);
              try {
                const next = structuredClone(db);
                next.assets.find((a) => a.id === asset.id)!.room = room.id;
                next.audit.unshift({
                  id: crypto.randomUUID(),
                  at: new Date().toISOString(),
                  message: `Chuyển ${asset.id} từ ${asset.room} vào phòng ${room.id}`,
                });
                if (
                  await commit(next, 'Đã thêm thiết bị vào ' + room.name + '.')
                )
                  setOpen(false);
                else
                  setError(
                    'Chưa lưu được thay đổi. Kiểm tra thông báo và thử lại.',
                  );
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setSaving(false);
              }
            }}
          >
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <Field label="Thiết bị hiện có *">
              <select
                required
                value={assetId}
                disabled={saving}
                onChange={(e) => {
                  setAssetId(e.target.value);
                  setError('');
                }}
              >
                <option value="">Chọn thiết bị</option>
                {candidates.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id} · {a.name} ·{' '}
                    {db.rooms.find((r) => r.id === a.room)?.name || a.room} ·
                    SL: {a.quantity ?? 1}
                  </option>
                ))}
              </select>
            </Field>
            {!candidates.length && (
              <p className="form-hint">
                Không có thiết bị đang quản lý ở phòng khác. Bạn có thể tạo
                thiết bị mới.
              </p>
            )}
            {asset && (
              <p className="form-hint">
                Vị trí hiện tại:{' '}
                {db.rooms.find((r) => r.id === asset.room)?.name || asset.room}.
                Số lượng: {asset.quantity ?? 1}.
                {held
                  ? ' Thiết bị đang được mượn, cần nhận trả trước khi chuyển.'
                  : ''}
              </p>
            )}
            <div className="form-actions">
              <button
                type="button"
                className="button secondary"
                disabled={saving}
                onClick={() => {
                  setOpen(false);
                  onCreate();
                }}
              >
                Tạo thiết bị mới
              </button>
              <button
                type="submit"
                className="button"
                disabled={saving || !asset || held}
              >
                {saving ? 'Đang lưu…' : 'Thêm vào phòng'}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
