import { useEffect, useRef, type ReactNode } from 'react';
import { CheckCircle2, Search, X } from 'lucide-react';
export function Header({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="section-eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="heading-actions">{actions}</div>
    </div>
  );
}
export function Status({
  value,
  good = true,
}: {
  value: string;
  good?: boolean;
}) {
  return <span className={'badge ' + (good ? 'green' : 'amber')}>{value}</span>;
}
export function Stats({
  items,
}: {
  items: { label: string; value: number; note: string }[];
}) {
  return (
    <div className="stats-grid">
      {items.map((s) => (
        <article key={s.label} className="stat-card">
          <div className="stat-top">
            <span>{s.label}</span>
            <CheckCircle2 size={17} />
          </div>
          <strong className="stat-number">
            {String(s.value).padStart(2, '0')}
          </strong>
          <div className="stat-note">{s.note}</div>
        </article>
      ))}
    </div>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <Search size={28} />
      <h3>{text}</h3>
      <p>Thay đổi bộ lọc hoặc bổ sung dữ liệu để tiếp tục.</p>
      {action}
    </div>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  const exit = () => {
    if (!dirty.current || confirm('Bỏ các thay đổi chưa lưu?')) close();
  };
  useEffect(() => {
    const old = document.activeElement as HTMLElement;
    ref.current?.showModal();
    return () => {
      old?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal directory-modal"
      onCancel={(e) => {
        e.preventDefault();
        exit();
      }}
      onChange={() => {
        dirty.current = true;
      }}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <button className="icon-btn" aria-label="Đóng biểu mẫu" onClick={exit}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
