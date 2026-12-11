import { useState } from 'react';
import { authApi } from '../api/authApi';
export default function ChangePassword({
  required,
  cancel,
  success,
}: {
  required: boolean;
  cancel: () => void;
  success: () => void;
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <div className="connection-screen flex min-h-dvh items-center justify-center p-6">
      <form
        className="card padded password-panel"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const f = new FormData(e.currentTarget);
          const current = String(f.get('current')),
            next = String(f.get('next'));
          if (next !== f.get('confirm')) {
            setError('Mật khẩu xác nhận chưa khớp.');
            return;
          }
          setBusy(true);
          setError('');
          try {
            await authApi.changePassword(current, next);
            success();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h1>Đổi mật khẩu</h1>
        <p>
          {required
            ? 'Tài khoản vừa được cấp hoặc đặt lại mật khẩu. Hãy đổi mật khẩu để tiếp tục.'
            : 'Mật khẩu mới sẽ được lưu vào tài khoản hiện có. Bạn cần đăng nhập lại sau khi đổi.'}
        </p>
        <label className="field">
          <span>Mật khẩu hiện tại</span>
          <input
            name="current"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        <label className="field">
          <span>Mật khẩu mới (ít nhất 12 ký tự)</span>
          <input
            name="next"
            type="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
          />
        </label>
        <label className="field">
          <span>Nhập lại mật khẩu mới</span>
          <input
            name="confirm"
            type="password"
            required
            minLength={12}
            autoComplete="new-password"
          />
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="form-actions">
          {!required && (
            <button type="button" className="button secondary" onClick={cancel}>
              Quay lại
            </button>
          )}
          <button className="button" disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu mật khẩu'}
          </button>
        </div>
      </form>
    </div>
  );
}
