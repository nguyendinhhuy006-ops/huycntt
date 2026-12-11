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
import type { Database } from '../domain/domain';
import { roles } from '../domain/domain';
import { authenticate, demoPassword, type Session } from '../domain/auth';
export default function Login({
  db,
  onLogin,
}: {
  db: Database;
  onLogin: (session: Session) => void;
}) {
  const [username, setUsername] = useState(''),
    [password, setPassword] = useState(''),
    [show, setShow] = useState(false),
    [error, setError] = useState('');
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
          Đăng nhập để theo dõi tài sản, xử lý mượn trả và bảo trì thiết bị
          trong cùng một không gian.
        </p>
        <div className="login-features">
          <span>
            <ShieldCheck />
            Quyền truy cập theo vai trò
          </span>
          <span>
            <Monitor />
            Không gian làm việc theo tài khoản
          </span>
          <span>
            <LockKeyhole />
            Theo dõi phiếu mượn cá nhân
          </span>
        </div>
        <div className="login-bottom">SMART CLASSROOM / CỔNG ĐĂNG NHẬP</div>
      </section>
      <section className="login-form">
        <span className="demo-pill">BẢN FRONTEND DEMO</span>
        <h2>Đăng nhập hệ thống</h2>
        <p>Sử dụng mã nhân sự, email hoặc tài khoản mẫu bên dưới.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError('');
            try {
              onLogin(authenticate(db, username, password));
            } catch (e) {
              setError((e as Error).message);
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
              placeholder="Ví dụ: admin hoặc ND-01"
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
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="button auth-submit">
            Đăng nhập <ArrowRight size={17} />
          </button>
        </form>
        <details className="auth-demo" open>
          <summary>Tài khoản dùng thử</summary>
          <p>
            Mật khẩu mẫu: <code>{demoPassword}</code>. Chọn tài khoản để điền
            vào biểu mẫu, sau đó nhấn Đăng nhập.
          </p>
          {(['admin', 'staff', 'lecturer'] as const).map((r, i) => (
            <button
              type="button"
              className="role-option"
              key={r}
              onClick={() => {
                setUsername(['admin', 'staff', 'giangvien'][i]);
                setPassword(demoPassword);
                setError('');
              }}
            >
              <span className="avatar">
                <ShieldCheck size={18} />
              </span>
              <span>
                <strong>{roles[r]}</strong>
                <small>
                  {r === 'admin'
                    ? 'Quản lý toàn bộ và phân quyền'
                    : r === 'staff'
                      ? 'Thiết bị, phòng học, mượn trả, bảo trì'
                      : 'Phiếu mượn và yêu cầu bảo trì của mình'}
                </small>
              </span>
              <ArrowRight size={16} />
            </button>
          ))}
        </details>
        <p className="demo-note">
          Tài khoản và mật khẩu ở đây dùng để thử giao diện. Xác thực an toàn và
          phân quyền dữ liệu thực tế cần backend.
        </p>
      </section>
    </div>
  );
}
