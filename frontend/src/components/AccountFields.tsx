import type { Person } from '../domain/domain';
import { online } from '../api/workspaceApi';
export function accountFieldsFromForm(form: FormData) {
  if (!online) return {};
  const username = String(form.get('username') || '').trim(),
    accountPassword = String(form.get('accountPassword') || '');
  return {
    ...(username ? { username } : {}),
    ...(accountPassword ? { accountPassword } : {}),
  };
}
export default function AccountFields({ person }: { person?: Person }) {
  if (!online) return null;
  return (
    <>
      <label className="field">
        <span>Tên đăng nhập (nếu cấp tài khoản)</span>
        <input
          name="username"
          autoComplete="off"
          maxLength={100}
          defaultValue={person?.username}
        />
      </label>
      <label className="field">
        <span>
          {person?.hasAccount
            ? 'Mật khẩu cấp lại (để trống để giữ nguyên)'
            : 'Mật khẩu tài khoản mới (ít nhất 12 ký tự)'}
        </span>
        <input
          name="accountPassword"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
        />
      </label>
    </>
  );
}
