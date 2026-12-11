import universityLogo from '../assets/hai-phong-university-logo.jpeg';
import { useState } from 'react';
import {
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  Monitor,
  ArrowRight,
} from 'lucide-react';
import DemoLogin from './Login';
import type { Database } from '../domain/domain';
import type { Session } from '../domain/auth';
export default function ConnectedLogin({
  db,
  onLogin,
  remoteLogin,
  serverError,
}: {
  db: Database;
  onLogin: (s: Session) => void;
  remoteLogin?: (u: string, p: string) => Promise<void>;
  serverError?: string;
}) {
  const [username, setUsername] = useState(''),
    [password, setPassword] = useState(''),
    [show, setShow] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  if (!remoteLogin) return <DemoLogin db={db} onLogin={onLogin} />;
  return (
    <div className="login auth-page">
      <section className="login-brand">
        <a className="brand" href="#/login">
          <img className="brand-mark" src={universityLogo} alt="Trường Đại học Hải Phòng" />
          smartclass<span className="brand-dot">.</span>
        </a>
        <span className="overline">QUẢN LÝ THIẾT BỊ & PHÒNG HỌC</span>
        <h1>
          Đúng người.
          <br />
          Đúng quyền.
          <br />
          <em>Vận hành thông suốt.</em>
        </h1>
        <p>
          Đăng nhập để theo dõi tài sản, xử lý mượn trả và bảo trì trên dữ liệu
          hiện có.
        </p>
        <div className="login-features">
          <span>
            <ShieldCheck />
            Quyền truy cập theo vai trò
          </span>
          <span>
            <Monitor />
            Dữ liệu đồng bộ giữa các tài khoản
          </span>
          <span>
            <LockKeyhole />
            Phiên đăng nhập được bảo vệ
          </span>
        </div>
        <div className="login-bottom">SMART CLASSROOM / CỔNG ĐĂNG NHẬP</div>
      </section>
      <section className="login-form">
        <span className="demo-pill">KẾT NỐI HỆ THỐNG</span>
        <h2>Đăng nhập hệ thống</h2>
        <p>
          Dùng tài khoản hiện có của bạn, ví dụ admin, nvien.hoa hoặc gv.hanh.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError('');
            try {
              await remoteLogin(username, password);
            } catch (e) {
              setError((e as Error).message || 'Không thể kết nối máy chủ.');
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="field">
            <span>Tài khoản</span>
            <input
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={busy}
            />
          </label>
          <label className="field auth-password">
            <span>Mật khẩu</span>
            <div>
              <input
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          {(error || serverError) && (
            <p className="form-error" role="alert">
              {error || serverError}
            </p>
          )}
          <button type="submit" className="button auth-submit" disabled={busy}>
            {busy ? 'Đang đăng nhập…' : 'Đăng nhập'} <ArrowRight size={17} />
          </button>
        </form>
        <p className="demo-note">
          Mật khẩu tài khoản cũ được giữ nguyên. Liên hệ quản trị viên nếu cần
          cấp lại mật khẩu.
        </p>
      </section>
    </div>
  );
}
