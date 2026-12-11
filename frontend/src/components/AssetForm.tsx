import { useState } from 'react';
import { Check } from 'lucide-react';
import type { Asset, Condition, Database } from '../domain/domain';
import { Field } from './UI';

export default function AssetForm({
  db,
  asset,
  save,
  defaultRoom,
}: {
  db: Database;
  defaultRoom?: string;
  asset?: Asset;
  save: (a: Asset) => void | Promise<void>;
}) {
  const [error, setError] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const id = String(f.get('id')).trim();
        const serial = String(f.get('serial')).trim();
        if (
          asset &&
          db.maintenance?.some(
            (m) => m.assetId === asset.id && m.status === 'Đang xử lý',
          ) &&
          f.get('condition') !== 'Bảo trì'
        ) {
          setError(
            'Thiết bị đang bảo trì. Hãy nghiệm thu trước khi đổi tình trạng.',
          );
          return;
        }
        if (!asset && !/^[A-Za-z0-9._-]{1,40}$/.test(id)) {
          setError(
            'Mã tài sản cần chữ không dấu, số, chấm hoặc gạch; tối đa 40 ký tự.',
          );
          return;
        }
        if (db.assets.some((a) => a.id === id && a.id !== asset?.id)) {
          setError('Mã tài sản đã tồn tại.');
          return;
        }
        if (
          serial &&
          db.assets.some((a) => a.serial === serial && a.id !== asset?.id)
        ) {
          setError('Serial đã được sử dụng.');
          return;
        }
        if (!String(f.get('name')).trim()) {
          setError('Tên thiết bị không được để trống.');
          return;
        }
        if (
          !db.categories.some(
            (c) =>
              c.name === String(f.get('category')) &&
              (c.active !== false || asset?.category === c.name),
          )
        ) {
          setError('Chọn một loại thiết bị đang sử dụng.');
          return;
        }
        if (
          f.get('supplier') &&
          !db.suppliers.some(
            (s) =>
              s.id === String(f.get('supplier')) &&
              (s.active !== false || asset?.supplier === s.id),
          )
        ) {
          setError('Chọn một nhà cung cấp đang hợp tác.');
          return;
        }
        if (
          !db.rooms.some(
            (r) =>
              r.id === String(f.get('room')) &&
              (r.roomStatus !== 'Ngừng sử dụng' || asset?.room === r.id),
          )
        ) {
          setError('Chọn một phòng đang được quản lý.');
          return;
        }
        await save({
          id,
          name: String(f.get('name')).trim(),
          serial,
          quantity: Number(f.get('quantity') || asset?.quantity || 1),
          category: String(f.get('category')),
          room: String(f.get('room')),
          supplier: String(f.get('supplier')),
          condition: String(f.get('condition')) as Condition,
          active: f.get('active') === 'true',
        });
      }}
    >
      <p className="form-hint">
        Giữ nguyên mã thiết bị và số lượng trong cơ sở dữ liệu.
      </p>
      <div className="form-grid">
        <Field label="Mã tài sản *">
          <input
            name="id"
            required
            defaultValue={asset?.id || ''}
            readOnly={!!asset}
          />
        </Field>
        <Field label="Tên thiết bị *">
          <input name="name" required defaultValue={asset?.name} />
        </Field>
        <Field label="Số lượng">
          <input
            name="quantity"
            type="number"
            min={0}
            max={100000}
            required
            defaultValue={asset?.quantity ?? 1}
          />
        </Field>
        <Field label="Serial">
          <input name="serial" defaultValue={asset?.serial} />
        </Field>
        <Field label="Loại thiết bị *">
          <select name="category" required defaultValue={asset?.category}>
            {db.categories
              .filter((c) => c.active !== false || c.name === asset?.category)
              .map((c) => (
                <option key={c.id}>{c.name}</option>
              ))}
          </select>
        </Field>
        <Field label="Phòng / vị trí *">
          <select
            name="room"
            defaultValue={asset?.room || defaultRoom || 'KHO'}
          >
            {db.rooms
              .filter(
                (r) => r.roomStatus !== 'Ngừng sử dụng' || r.id === asset?.room,
              )
              .map((r) => (
                <option value={r.id} key={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Nhà cung cấp">
          <select name="supplier" defaultValue={asset?.supplier || ''}>
            <option value="">Chưa chọn nhà cung cấp</option>
            {db.suppliers
              .filter((s) => s.active !== false || s.id === asset?.supplier)
              .map((s) => (
                <option value={s.id} key={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Tình trạng vật lý">
          <select name="condition" defaultValue={asset?.condition || 'Tốt'}>
            {['Tốt', 'Hỏng', 'Bảo trì'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <Field label="Quản lý sử dụng">
          <select name="active" defaultValue={String(asset?.active ?? true)}>
            <option value="true">Đang quản lý</option>
            <option value="false">Ngừng sử dụng</option>
          </select>
        </Field>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button className="button" type="submit">
          <Check size={17} /> Lưu thiết bị
        </button>
      </div>
    </form>
  );
}
