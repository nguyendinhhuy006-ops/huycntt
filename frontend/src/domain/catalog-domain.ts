import type { CatalogEntry, Database } from './domain.ts';
export type CatalogKind = 'categories' | 'suppliers';
export const normalizeText = (s: string) =>
  s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');

/** Bổ sung trường mặc định, giữ nguyên ID và mọi thông tin đã lưu ở phiên bản cũ. */
export function upgradeCatalogs(db: Database): Database {
  return {
    ...db,
    categories: db.categories.map((c) => ({
      active: true,
      code: c.id,
      unit: 'Chiếc',
      ...c,
    })),
    suppliers: db.suppliers.map((s) => ({ active: true, ...s })),
  };
}
export function relatedAssets(
  db: Database,
  kind: CatalogKind,
  entry: CatalogEntry,
) {
  return db.assets.filter((a) =>
    kind === 'categories' ? a.category === entry.name : a.supplier === entry.id,
  );
}
export function missingCatalogInfo(
  kind: CatalogKind,
  entry: CatalogEntry,
): string[] {
  if (kind === 'suppliers')
    return [
      !entry.contactName?.trim() ? 'người liên hệ' : '',
      !entry.phone?.trim() && !entry.email?.trim()
        ? 'điện thoại hoặc email'
        : '',
      !entry.address?.trim() ? 'địa chỉ' : '',
    ].filter(Boolean);
  return [
    !entry.detail?.trim() ? 'mô tả' : '',
    !entry.unit?.trim() ? 'đơn vị tính' : '',
  ].filter(Boolean);
}
export function contactHref(
  type: 'email' | 'phone' | 'website',
  value?: string,
): string | undefined {
  if (!value) return;
  if (type === 'email')
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
      ? 'mailto:' + value
      : undefined;
  if (type === 'phone')
    return /^[+\d\s().-]+$/.test(value) && value.replace(/\D/g, '').length >= 8
      ? 'tel:' + value.replace(/[^\d+]/g, '')
      : undefined;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return;
  }
}
export function saveCatalog(
  db: Database,
  kind: CatalogKind,
  input: CatalogEntry,
  originalId?: string,
): Database {
  const entry: CatalogEntry = { ...input };
  for (const key of [
    'id',
    'name',
    'detail',
    'code',
    'unit',
    'contactName',
    'phone',
    'email',
    'address',
    'website',
    'taxCode',
  ] as const) {
    if (typeof entry[key] === 'string') entry[key] = entry[key]!.trim();
  }
  if (!entry.id || !/^[A-Za-z0-9._-]{1,40}$/.test(entry.id))
    throw new Error(
      'Mã chỉ gồm chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới (tối đa 40 ký tự).',
    );
  if (!entry.name || entry.name.length > 160)
    throw new Error('Tên bắt buộc, tối đa 160 ký tự.');
  const old = originalId
    ? db[kind].find((e) => e.id === originalId)
    : undefined;
  if (originalId && !old)
    throw new Error('Bản ghi không còn tồn tại. Hãy tải lại danh sách.');
  if (old && entry.id !== old.id)
    throw new Error('Không thể thay đổi mã của hồ sơ đã tạo.');
  const others = db[kind].filter((e) => e.id !== originalId);
  if (others.some((e) => normalizeText(e.id) === normalizeText(entry.id)))
    throw new Error('Mã đã tồn tại, kể cả trong danh mục ngừng sử dụng.');
  if (others.some((e) => normalizeText(e.name) === normalizeText(entry.name)))
    throw new Error('Tên đã tồn tại. Vui lòng dùng tên khác.');
  if (kind === 'categories') {
    if (!entry.code || !/^[A-Za-z0-9._-]{1,20}$/.test(entry.code))
      throw new Error(
        'Mã viết tắt bắt buộc, tối đa 20 ký tự chữ không dấu, số, chấm hoặc gạch.',
      );
    if (
      others.some(
        (e) => normalizeText(e.code || e.id) === normalizeText(entry.code!),
      )
    )
      throw new Error('Mã viết tắt đã tồn tại.');
    if (!entry.unit || entry.unit.length > 30)
      throw new Error('Đơn vị tính bắt buộc, tối đa 30 ký tự.');
    if (
      entry.warrantyMonths !== undefined &&
      (!Number.isInteger(entry.warrantyMonths) ||
        entry.warrantyMonths < 0 ||
        entry.warrantyMonths > 240)
    )
      throw new Error(
        'Bảo hành tham khảo phải là số nguyên từ 0 đến 240 tháng.',
      );
  } else {
    if (entry.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry.email))
      throw new Error('Email không hợp lệ.');
    if (
      entry.phone &&
      (!/^[+\d\s().-]+$/.test(entry.phone) ||
        entry.phone.replace(/\D/g, '').length < 8 ||
        entry.phone.replace(/\D/g, '').length > 16)
    )
      throw new Error('Số điện thoại cần từ 8 đến 16 chữ số.');
    if (entry.website) {
      try {
        const url = new URL(entry.website);
        if (!['https:', 'http:'].includes(url.protocol)) throw new Error();
      } catch {
        throw new Error(
          'Website phải là địa chỉ bắt đầu bằng https:// hoặc http://.',
        );
      }
    }
    if (
      entry.taxCode &&
      others.some(
        (e) =>
          e.taxCode &&
          normalizeText(e.taxCode) === normalizeText(entry.taxCode!),
      )
    )
      throw new Error('Mã số thuế đã được sử dụng bởi nhà cung cấp khác.');
  }
  const next = structuredClone(db);
  const now = new Date().toISOString();
  entry.updatedAt = now;
  // Không tự suy đoán thời điểm tạo của hồ sơ cũ.
  if (!old) entry.createdAt = now;
  else if (old.createdAt) entry.createdAt = old.createdAt;
  const index = next[kind].findIndex((e) => e.id === originalId);
  if (index < 0) next[kind].unshift(entry);
  else next[kind][index] = entry;
  // Dữ liệu v1 tham chiếu loại bằng tên: đổi tên và cập nhật tài sản trong cùng lần lưu.
  if (kind === 'categories' && old && old.name !== entry.name) {
    next.assets = next.assets.map((a) =>
      a.category === old.name ? { ...a, category: entry.name } : a,
    );
  }
  next.audit.unshift({
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    message: `${old ? 'Cập nhật' : 'Thêm'} ${kind === 'categories' ? 'loại thiết bị' : 'nhà cung cấp'} ${entry.id} · ${entry.name}`,
  });
  return next;
}
