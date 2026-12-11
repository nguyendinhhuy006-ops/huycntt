import { useEffect, useRef, type ReactNode } from 'react';
import { Laptop, Mic, Monitor, Projector, Search, X } from 'lucide-react';

export function Badge({ value }: { value: string }) {
  return (
    <span
      className={
        'badge ' +
        (['Sẵn sàng', 'Tốt', 'Hoàn tất', 'Hoạt động'].includes(value)
          ? 'green'
          : ['Đang mượn', 'Đã duyệt'].includes(value)
            ? 'blue'
            : ['Chờ duyệt', 'Trả một phần'].includes(value)
              ? 'amber'
              : 'red')
      }
    >
      {value}
    </span>
  );
}
export function Button({
  children,
  onClick,
  secondary = false,
  disabled = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={'button ' + (secondary ? 'secondary' : '')}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
export function Heading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="heading-actions">{action}</div>
    </div>
  );
}
export function Empty({
  text = 'Không tìm thấy dữ liệu phù hợp.',
}: {
  text?: string;
}) {
  return (
    <div className="empty">
      <Search />
      <h3>{text}</h3>
      <p>Thử thay đổi từ khóa hoặc bộ lọc.</p>
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  const requestClose = () => {
    if (!dirty.current || confirm('Bỏ các thay đổi chưa lưu?')) close();
  };
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    dialog.current?.showModal();
    return () => previous?.focus();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onChange={() => {
        dirty.current = true;
      }}
      onClick={(e) => {
        if (e.target === dialog.current) requestClose();
      }}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <button className="icon-btn" onClick={requestClose} aria-label="Đóng">
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function AssetIcon({ category }: { category: string }) {
  const Icon =
    category === 'Máy chiếu'
      ? Projector
      : category === 'Âm thanh'
        ? Mic
        : category === 'Máy tính'
          ? Laptop
          : Monitor;
  return (
    <span
      className={
        'asset-icon tone-' +
        (category === 'Âm thanh'
          ? 'orange'
          : category === 'Máy tính'
            ? 'purple'
            : 'teal')
      }
    >
      <Icon size={20} />
    </span>
  );
}
