import type { Database } from '../domain/domain';
import { seed } from '../domain/seed';
import { upgradeCatalogs } from '../domain/catalog-domain';
export const demoDatabaseKey = 'smart-classroom.react-demo.v1';
// Adapter demo riêng; không dùng chung dữ liệu của giao diện HTML cũ.
export const demoRepository = {
  load(): { data: Database; warning?: string } {
    try {
      const raw = localStorage.getItem(demoDatabaseKey);
      if (!raw) return { data: upgradeCatalogs(structuredClone(seed)) };
      const data = JSON.parse(raw);
      if (
        ![
          'assets',
          'loans',
          'rooms',
          'categories',
          'suppliers',
          'people',
          'audit',
        ].every((k) => Array.isArray(data[k]))
      )
        throw new Error('Invalid data');
      return { data: upgradeCatalogs(data) };
    } catch {
      return {
        data: upgradeCatalogs(structuredClone(seed)),
        warning:
          'Không đọc được dữ liệu đã lưu. Đang hiển thị dữ liệu mẫu; chưa ghi đè dữ liệu cũ.',
      };
    }
  },
  save(data: Database) {
    localStorage.setItem(demoDatabaseKey, JSON.stringify(data));
  },
};
