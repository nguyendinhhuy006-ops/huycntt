import universityLogo from './assets/hai-phong-university-logo.jpeg';
import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Monitor,
  ArrowLeftRight,
  Building2,
  Tags,
  Truck,
  Users,
  BarChart3,
  Sparkles,
  Search,
  ArrowUpRight,
  ChevronRight,
  Menu,
  X,
  LogOut,
  Wrench,
  CheckCircle2,
  Bell,
} from 'lucide-react';
import { assetState, csvCell, roles, transition } from './domain/domain';
import type { Asset, Condition, Database, Loan } from './domain/domain';
import { demoDatabaseKey, demoRepository } from './utils/demoRepository';
import { downloadCsv } from './utils/downloadCsv';
import { authApi } from './api/authApi';
import { ApiError } from './api/httpClient';
import { emptyDatabase, online, workspaceApi } from './api/workspaceApi';
import type { Workspace } from './types/workspace';
import ChangePassword from './pages/ChangePassword';
import Catalog from './pages/Catalog';
import Directory from './pages/Directory';
import ReportsPage from './pages/Reports';
import AssetList from './pages/AssetList';
import LoanList from './pages/LoanList';
import Dashboard from './pages/Dashboard';
import Assistant from './pages/Assistant';
import AssetDetail from './pages/AssetDetail';
import AssetForm from './components/AssetForm';
import { LoanDetail, LoanForm, ReturnForm } from './pages/LoanWorkspace';
import { Button, Empty, Heading, Modal } from './components/WorkspaceUI';
import { go, useRoute } from './utils/workspaceNavigation';
import MaintenancePage from './pages/Maintenance';
import MaintenanceRequests from './pages/MaintenanceRequests';
import Login from './pages/ConnectedLogin';
import Access from './pages/Access';
import Notifications from './pages/Notifications';
import {
  canAccess,
  canCommit,
  readSession,
  sessionKey,
  sessionPerson,
  type Session,
} from './domain/auth';

const nav = [
  { key: 'dashboard', title: 'Tổng quan', icon: LayoutDashboard },
  { key: 'assets', title: 'Thiết bị', icon: Monitor },
  { key: 'loans', title: 'Mượn / trả', icon: ArrowLeftRight },
  { key: 'rooms', title: 'Phòng học', icon: Building2 },
  { key: 'categories', title: 'Loại thiết bị', icon: Tags },
  { key: 'suppliers', title: 'Nhà cung cấp', icon: Truck },
  { key: 'maintenance', title: 'Bảo trì thiết bị', icon: Wrench },
  { key: 'notifications', title: 'Thông báo', icon: Bell },
  { key: 'permissions', title: 'Phân quyền actor', icon: Users },
  { key: 'reports', title: 'Thống kê & báo cáo', icon: BarChart3 },
  { key: 'people', title: 'Nhân sự & tài khoản', icon: Users },
  { key: 'assistant', title: 'Trợ lý AI', icon: Sparkles },
];
export default function App() {
  const [loaded] = useState<{ data: Database; warning?: string }>(() =>
    online ? { data: structuredClone(emptyDatabase) } : demoRepository.load(),
  );
  const [db, setDb] = useState(loaded.data);
  const [session, setSession] = useState<Session | null>(() =>
    online ? null : readSession(),
  );
  const [loading, setLoading] = useState(online),
    [busy, setBusy] = useState(false),
    [connectionError, setConnectionError] = useState('');
  const [passwordRequired, setPasswordRequired] = useState(false),
    [passwordOpen, setPasswordOpen] = useState(false);
  const revision = useRef(''),
    pending = useRef(false),
    stateEpoch = useRef(0);
  function applyWorkspace(value: Workspace) {
    setDb(value.database);
    setSession(value.session);
    revision.current = value.revision;
    setPasswordRequired(value.mustChangePassword);
    setConnectionError('');
  }
  async function refresh() {
    const epoch = stateEpoch.current;
    const value = await workspaceApi.load();
    if (epoch === stateEpoch.current && !pending.current) applyWorkspace(value);
  }
  useEffect(() => {
    if (!online) return;
    let active = true;
    workspaceApi
      .load()
      .then((v) => {
        if (active) applyWorkspace(v);
      })
      .catch((e) => {
        if (active && (!(e instanceof ApiError) || e.status !== 401))
          setConnectionError(e.message || 'Không thể kết nối máy chủ.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!online || !session) return;
    const timer = setInterval(() => {
      if (
        pending.current ||
        document.hidden ||
        document.querySelector(
          'dialog[open],input:focus,textarea:focus,select:focus',
        )
      )
        return;
      refresh().catch((e) => {
        if (e instanceof ApiError && e.status === 401) {
          setSession(null);
          setDb(structuredClone(emptyDatabase));
        } else setConnectionError('Chưa đồng bộ được với máy chủ.');
      });
    }, 15000);
    return () => clearInterval(timer);
  }, [session?.personId]);
  const [toast, setToast] = useState(loaded.warning || '');
  const [mobile, setMobile] = useState(false);
  const [newAssetRoom, setNewAssetRoom] = useState<string | undefined>(
    undefined,
  );
  const [assetModal, setAssetModal] = useState<Asset | 'new' | null>(null);
  const [returnLoan, setReturnLoan] = useState<Loan | null>(null);
  const path = useRoute();
  const [page, id] = path.split('?')[0].split('/');
  const me = sessionPerson(db, session);
  const role = me?.role || null;
  const actorId = me?.id || '';
  const unreadCount = (db.notifications || []).filter(
    (n) => n.recipientId === actorId && !n.readAt,
  ).length;
  const manage = role === 'admin' || role === 'staff';
  const allowedNav = nav.filter((n) => role && canAccess(role, n.key));
  const permitted = allowedNav.some((n) => n.key === page);
  const loans =
    role === 'lecturer'
      ? db.loans.filter((l) => l.borrowerId === actorId)
      : db.loans;
  useEffect(() => {
    if (!session) return;
    const t = setTimeout(
      () => {
        setSession(null);
        sessionStorage.removeItem(sessionKey);
        setAssetModal(null);
        setReturnLoan(null);
      },
      Math.max(0, session.expiresAt - Date.now()),
    );
    return () => clearTimeout(t);
  }, [session]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    setMobile(false);
  }, [path]);
  useEffect(() => {
    if (online) return;
    const sync = (e: StorageEvent) => {
      if (e.key !== demoDatabaseKey) return;
      const updated = demoRepository.load();
      if (!updated.warning) setDb(updated.data);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        document.getElementById('quick-search')?.focus();
      }
    };
    document.addEventListener('keydown', fn);
    return () => document.removeEventListener('keydown', fn);
  }, []);
  async function commit(next: Database, message: string): Promise<boolean> {
    if (online) {
      if (pending.current) return false;
      pending.current = true;
      stateEpoch.current++;
      setBusy(true);
      try {
        applyWorkspace(await workspaceApi.commit(db, next, revision.current));
        setToast(message);
        return true;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          setSession(null);
          setDb(structuredClone(emptyDatabase));
        }
        setToast((e as Error).message || 'Chưa lưu được dữ liệu.');
        return false;
      } finally {
        pending.current = false;
        setBusy(false);
      }
    }
    if (!canCommit(me, db, next)) {
      setToast('Thao t\u00e1c kh\u00f4ng \u0111\u01b0\u1ee3c ph\u00e9p.');
      return false;
    }
    try {
      demoRepository.save(next);
      setDb(next);
      setToast(message);
      return true;
    } catch {
      setToast('Không thể lưu trên trình duyệt. Thay đổi chưa được áp dụng.');
      return false;
    }
  }
  async function run(
    loan: Loan,
    action: Parameters<typeof transition>[2],
    items?: { assetId: string; condition: Condition }[],
  ) {
    if (!role) return;
    try {
      return await commit(
        transition(db, loan.id, action, role, items, actorId),
        'Đã cập nhật phiếu ' + loan.id,
      );
    } catch (e) {
      setToast((e as Error).message);
      return false;
    }
  }
  function finishLogin(value: Session) {
    sessionStorage.setItem(sessionKey, JSON.stringify(value));
    setSession(value);
    setAssetModal(null);
    setReturnLoan(null);
    const person = sessionPerson(db, value)!;
    go(
      canAccess(person.role, page)
        ? path
        : person.role === 'lecturer'
          ? 'assets'
          : 'dashboard',
    );
  }
  async function logout() {
    stateEpoch.current++;
    try {
      if (online) await authApi.logout();
      setSession(null);
      if (online) setDb(structuredClone(emptyDatabase));
      sessionStorage.removeItem(sessionKey);
      setAssetModal(null);
      setReturnLoan(null);
      setToast('');
      go('login');
    } catch (e) {
      setToast((e as Error).message);
    }
  }

  function exportAssets(rows = db.assets) {
    downloadCsv(
      'thiet-bi.csv',
      [
        [
          'Mã tài sản',
          'Tên thiết bị',
          'Loại',
          'Phòng',
          'Số lượng',
          'Tình trạng',
          'Sử dụng',
        ],
        ...rows.map((a) => [
          a.id,
          a.name,
          a.category,
          a.room,
          a.quantity ?? 1,
          a.condition,
          assetState(db, a),
        ]),
      ],
      csvCell,
    );
    setToast('Đã tải file CSV, có thể mở bằng Excel.');
  }
  if (loading)
    return (
      <div
        className="connection-screen flex min-h-dvh items-center justify-center p-6"
        role="status"
      >
        Đang kết nối hệ thống…
      </div>
    );
  if (!role || page === 'login')
    return (
      <Login
        db={db}
        onLogin={finishLogin}
        serverError={connectionError}
        remoteLogin={
          online
            ? async (username, password) => {
                const value = await authApi.login(username, password);
                applyWorkspace(value);
                const person = value.database.people.find(
                  (p) => p.id === value.session.personId,
                )!;
                go(person.role === 'lecturer' ? 'assets' : 'dashboard');
              }
            : undefined
        }
      />
    );
  if (online && (passwordRequired || passwordOpen))
    return (
      <ChangePassword
        required={passwordRequired}
        cancel={() => setPasswordOpen(false)}
        success={() => {
          setSession(null);
          setDb(structuredClone(emptyDatabase));
          setPasswordOpen(false);
          setPasswordRequired(false);
          go('login');
        }}
      />
    );
  return (
    <div
      className="shell"
      aria-busy={busy}
      onKeyDownCapture={(e) => {
        if (busy) e.preventDefault();
      }}
    >
      {mobile && (
        <button
          className="mobile-scrim"
          aria-label="Đóng menu"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={'sidebar ' + (mobile ? 'open' : '')}>
        <a className="brand" href={'#/' + (manage ? 'dashboard' : 'assets')}>
          <img className="brand-mark" src={universityLogo} alt="Trường Đại học Hải Phòng" />
          <span>
            smartclass<span className="brand-dot">.</span>
            <small>QUẢN LÝ THIẾT BỊ</small>
          </span>
        </a>
        <div className="workspace">
          <span className="workspace-icon">
            <Building2 size={17} />
          </span>
          <span>
            <strong>Cơ sở chính</strong>
            <small>Không gian làm việc</small>
          </span>
          <ChevronRight size={15} />
        </div>
        <span className="nav-caption">KHÔNG GIAN CỦA BẠN</span>
        <nav>
          {allowedNav.map((n, i) => (
            <React.Fragment key={n.key}>
              {i === 4 && (
                <span className="nav-caption section-caption">
                  DANH MỤC & HỆ THỐNG
                </span>
              )}
              <a
                href={'#/' + n.key}
                className={'nav-link ' + (n.key === page ? 'active' : '')}
              >
                <n.icon size={19} />
                <span>{n.title}</span>
                {n.key === 'assets' && <small>{db.assets.length}</small>}
                {n.key === 'notifications' && unreadCount > 0 && (
                  <small>{unreadCount}</small>
                )}
                {n.key === 'assistant' && (
                  <span className="new-label">MỚI</span>
                )}
              </a>
            </React.Fragment>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="ai-promo">
            <span className="ai-star">
              <Sparkles size={19} />
            </span>
            <strong>Một chút trợ giúp từ AI</strong>
            <p>Tìm thiết bị, nhắc việc và lên kế hoạch cho buổi giảng.</p>
            <a href="#/assistant">
              Khám phá trợ lý <ArrowUpRight size={15} />
            </a>
          </div>
          <div className="profile">
            <span className="avatar">
              {me?.name
                .split(' ')
                .slice(-2)
                .map((x) => x[0])
                .join('')}
            </span>
            <span>
              <strong>{me?.name}</strong>
              <small>{roles[role]}</small>
            </span>
            <button
              aria-label={online ? 'Đăng xuất' : 'Đăng xuất demo'}
              className="logout"
              onClick={logout}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <div className="crumb">
            <button
              className="icon-btn mobile-toggle"
              aria-label="Mở menu"
              onClick={() => setMobile(!mobile)}
            >
              <Menu />
            </button>
            <span>Không gian làm việc</span>
            <ChevronRight size={14} />
            <strong>
              {nav.find((n) => n.key === page)?.title || 'Trang không tồn tại'}
            </strong>
          </div>
          <div className="top-actions">
            <a
              className="notification-bell"
              href="#/notifications"
              aria-label={'Thông báo, ' + unreadCount + ' chưa đọc'}
            >
              <Bell size={19} />
              {unreadCount > 0 && (
                <b>{unreadCount > 99 ? '99+' : unreadCount}</b>
              )}
            </a>
            <form
              className="top-search"
              onSubmit={async (e) => {
                e.preventDefault();
                const q = String(new FormData(e.currentTarget).get('q') || '');
                go('assets?q=' + encodeURIComponent(q));
              }}
            >
              <Search size={15} />
              <input
                id="quick-search"
                name="q"
                aria-label="Tìm nhanh thiết bị"
                placeholder="Tìm thiết bị…"
                type="search"
              />
              <kbd>⌘ K</kbd>
            </form>
            {online ? (
              <div className="connection-tools">
                <span className="demo-pill sync-label">Đã kết nối</span>
                <button
                  className="text-link"
                  onClick={() => refresh().catch((e) => setToast(e.message))}
                >
                  Làm mới
                </button>
                <button
                  className="text-link"
                  onClick={() => setPasswordOpen(true)}
                >
                  Đổi mật khẩu
                </button>
              </div>
            ) : (
              <span className="demo-pill">
                <span /> Dữ liệu mẫu
              </span>
            )}
            <span className="role-switch" aria-label="Vai trò hiện tại">
              {roles[role]}
            </span>
            <span className="avatar small">
              {me?.name
                .split(' ')
                .slice(-2)
                .map((x) => x[0])
                .join('')}
            </span>
          </div>
        </header>
        {connectionError && (
          <div className="connection-warning" role="alert">
            {connectionError}
          </div>
        )}
        <div className="content" key={path}>
          {!permitted ? (
            <>
              <Heading
                title="Không thể mở trang này"
                description="Trang không tồn tại hoặc vai trò hiện tại không có quyền truy cập."
              />
              <Button onClick={() => go(manage ? 'dashboard' : 'assets')}>
                Về trang bắt đầu
              </Button>
            </>
          ) : page === 'dashboard' ? (
            <Dashboard db={db} onAdd={() => setAssetModal('new')} />
          ) : page === 'assets' ? (
            id ? (
              <AssetDetail
                db={db}
                id={id}
                manage={manage}
                edit={setAssetModal}
                historyLoans={loans}
              />
            ) : (
              <AssetList
                db={db}
                manage={manage}
                edit={setAssetModal}
                exportRows={exportAssets}
              />
            )
          ) : page === 'loans' ? (
            id === 'new' ? (
              <LoanForm
                db={db}
                role={role}
                actorId={actorId}
                commit={commit}
                notify={setToast}
              />
            ) : id ? (
              <LoanDetail
                loan={loans.find((l) => l.id === id)}
                db={db}
                manage={manage}
                run={run}
                onReturn={setReturnLoan}
              />
            ) : (
              <LoanList loans={loans} db={db} />
            )
          ) : page === 'reports' ? (
            <ReportsPage db={db} />
          ) : page === 'maintenance' ? (
            manage ? (
              <MaintenancePage
                db={db}
                role={role}
                actorId={actorId}
                commit={commit}
              />
            ) : (
              <MaintenanceRequests db={db} actorId={actorId} commit={commit} />
            )
          ) : page === 'permissions' ? (
            <Access db={db} />
          ) : page === 'notifications' ? (
            <Notifications db={db} actorId={actorId} commit={commit} />
          ) : page === 'assistant' ? (
            <Assistant
              key={actorId}
              db={db}
              loans={loans}
              manage={manage}
              actorId={actorId}
            />
          ) : page === 'categories' || page === 'suppliers' ? (
            <Catalog kind={page} id={id} db={db} commit={commit} />
          ) : page === 'rooms' || page === 'people' ? (
            <Directory
              kind={page}
              id={id}
              db={db}
              actorId={actorId}
              commit={commit}
              onCreateAsset={(roomId) => {
                setNewAssetRoom(roomId);
                setAssetModal('new');
              }}
            />
          ) : (
            <Empty />
          )}
        </div>
        <footer className="page-footer">
          <span>
            Smart Classroom <span>·</span> Để mỗi lớp học luôn sẵn sàng.
          </span>
          <span>
            {online ? 'SQL Server / dữ liệu hiện có' : 'Frontend demo / v0.1'}
          </span>
        </footer>
      </main>
      {busy && (
        <div className="sync-overlay" role="status">
          <span>Đang lưu dữ liệu…</span>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={20} />
          {toast}
          <button aria-label="Đóng thông báo" onClick={() => setToast('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {assetModal && (
        <Modal
          title={assetModal === 'new' ? 'Thêm thiết bị' : 'Chỉnh sửa thiết bị'}
          close={() => {
            setAssetModal(null);
            setNewAssetRoom(undefined);
          }}
        >
          <AssetForm
            db={db}
            defaultRoom={newAssetRoom}
            asset={assetModal === 'new' ? undefined : assetModal}
            save={async (asset) => {
              const next = structuredClone(db);
              const i = next.assets.findIndex((a) => a.id === asset.id);
              if (i < 0) next.assets.push(asset);
              else next.assets[i] = asset;
              next.audit.unshift({
                id: crypto.randomUUID(),
                at: new Date().toISOString(),
                message: `${i < 0 ? 'Thêm' : 'Cập nhật'} ${asset.id} · ${asset.name}`,
              });
              if (await commit(next, 'Đã lưu thiết bị.')) {
                setAssetModal(null);
                setNewAssetRoom(undefined);
              }
            }}
          />
        </Modal>
      )}
      {returnLoan && (
        <Modal
          title={'Ghi nhận trả · ' + returnLoan.id}
          close={() => setReturnLoan(null)}
        >
          <ReturnForm
            loan={returnLoan}
            db={db}
            save={async (items) => {
              if (await run(returnLoan, 'return', items)) setReturnLoan(null);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
