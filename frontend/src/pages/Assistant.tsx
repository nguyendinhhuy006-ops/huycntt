import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CircleHelp,
  Clock,
  Package,
  Projector,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';
import { available, assetState, isOverdue } from '../domain/domain';
import type { Database, Loan } from '../domain/domain';
import { AssetIcon, Button, Heading } from '../components/WorkspaceUI';
import { normalizeSearch } from '../utils/workspaceFormatting';
import { go } from '../utils/workspaceNavigation';

type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  assets?: string[];
  action?: 'pending' | 'late' | 'draft';
  at?: string;
};
export default function Assistant({
  db,
  loans,
  manage,
  actorId,
}: {
  db: Database;
  loans: Loan[];
  manage: boolean;
  actorId: string;
}) {
  const conversationKey =
    'smart-assistant.' + actorId + (manage ? '.management' : '.personal');
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(conversationKey) || '[]');
      return Array.isArray(saved)
        ? saved.filter(
            (m) =>
              m &&
              ['user', 'assistant'].includes(m.role) &&
              typeof m.text === 'string' &&
              typeof m.id === 'string',
          )
        : [];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, thinking]);
  useEffect(() => {
    try {
      sessionStorage.setItem(conversationKey, JSON.stringify(messages));
    } catch {
      /* Hội thoại vẫn hoạt động khi trình duyệt chặn lưu. */
    }
  }, [messages, conversationKey]);
  const prompts = [
    'Tìm máy chiếu đang sẵn sàng',
    'Hôm nay cần xử lý việc gì?',
    'Gợi ý thiết bị cho buổi giảng',
  ];
  function send(value: string) {
    if (!value.trim() || thinking) return;
    setMessages((m) => [
      ...m,
      {
        id: crypto.randomUUID(),
        role: 'user',
        text: value.trim(),
        at: new Date().toISOString(),
      },
    ]);
    setInput('');
    setThinking(true);
    timer.current = setTimeout(() => {
      const q = normalizeSearch(value);
      let reply: Omit<Message, 'id' | 'role'>;
      if (
        q.includes('may chieu') ||
        (q.includes('thiet bi') && q.includes('san sang'))
      ) {
        const assets = db.assets.filter(
          (a) =>
            available(db, a.id) &&
            (q.includes('may chieu')
              ? normalizeSearch(a.name + ' ' + a.category).includes('may chieu')
              : true),
        );
        reply = {
          text: assets.length
            ? `Có ${assets.length} thiết bị phù hợp đang sẵn sàng trong dữ liệu hiện tại. Hãy kiểm tra lại khi bàn giao.`
            : 'Chưa có thiết bị phù hợp đang sẵn sàng.',
          assets: assets.map((a) => a.id),
        };
      } else if (
        q.includes('viec') ||
        q.includes('qua han') ||
        q.includes('cho duyet')
      ) {
        const late = loans.filter((l) => isOverdue(l)).length,
          pending = loans.filter((l) => l.status === 'Chờ duyệt').length;
        reply = {
          text: `Trong phạm vi ${manage ? 'quản lý của bạn' : 'phiếu của bạn'}: ${pending} phiếu chờ duyệt và ${late} phiếu quá hạn. Đây là tổng hợp từ dữ liệu hiện tại, không phải thông báo gửi tới người mượn.`,
          action: q.includes('qua han') ? 'late' : 'pending',
        };
      } else if (q.includes('goi y') || q.includes('buoi giang')) {
        const assets = db.assets
          .filter(
            (a) =>
              available(db, a.id) &&
              ['may chieu', 'am thanh', 'loa', 'micro'].some((word) =>
                normalizeSearch(a.name + ' ' + a.category).includes(word),
              ),
          )
          .slice(0, 3);
        reply = {
          text: 'Gợi ý sơ bộ cho buổi giảng có trình chiếu và âm thanh. Bạn cần bổ sung phòng, thời gian và mục đích trong biểu mẫu trước khi gửi; danh sách này chưa giữ chỗ thiết bị.',
          assets: assets.map((a) => a.id),
          action: 'draft',
        };
      } else {
        reply = {
          text: 'Bản demo hiện hỗ trợ ba tác vụ: tìm máy chiếu sẵn sàng, tổng hợp việc cần xử lý và gợi ý thiết bị cho buổi giảng. Chọn một câu hỏi gợi ý để thử. AI thật chưa được kết nối.',
        };
      }
      setMessages((m) => [
        ...m,
        {
          ...reply,
          id: crypto.randomUUID(),
          role: 'assistant',
          at: new Date().toISOString(),
        },
      ]);
      setThinking(false);
    }, 550);
  }
  return (
    <>
      <Heading
        title="Trợ lý quản lý thông minh"
        description="Tìm nhanh thiết bị, nắm việc cần làm và chuẩn bị buổi giảng."
        action={
          <>
            <span className="demo-pill">
              <Sparkles size={13} /> AI theo kịch bản demo
            </span>
            {thinking ? (
              <Button
                secondary
                onClick={() => {
                  if (timer.current) clearTimeout(timer.current);
                  setThinking(false);
                }}
              >
                Dừng phản hồi
              </Button>
            ) : (
              <Button
                secondary
                onClick={() => {
                  if (
                    !messages.length ||
                    confirm('Bắt đầu cuộc trò chuyện mới?')
                  )
                    setMessages([]);
                }}
              >
                Cuộc trò chuyện mới
              </Button>
            )}
          </>
        }
      />
      <div className="assistant-layout">
        <section className="card chat">
          <div className="chat-heading">
            <span className="sparkle-box">
              <Sparkles size={21} />
            </span>
            <div>
              <strong>Smart Assistant</strong>
              <small>
                <span className="live-dot" /> Sẵn sàng hỗ trợ
              </small>
            </div>
            <span className="chat-tag">Bản thử nghiệm</span>
          </div>
          <div className="chat-messages" aria-live="polite">
            {messages.length === 0 && (
              <div className="chat-welcome">
                <span className="big-sparkle">
                  <Sparkles size={32} />
                </span>
                <h2>Hôm nay, tôi có thể giúp gì?</h2>
                <p>
                  Bắt đầu từ một câu hỏi. Thiết bị và các công việc
                  <br className="desktop-break" /> của bạn sẽ dễ tìm hơn một
                  chút.
                </p>
                <div className="prompt-list">
                  {prompts.map((p, i) => (
                    <button key={p} onClick={() => send(p)}>
                      <span>
                        {i === 0 ? (
                          <Projector size={18} />
                        ) : i === 1 ? (
                          <Clock size={18} />
                        ) : (
                          <Sparkles size={18} />
                        )}
                      </span>
                      {p}
                      <ArrowUpRight size={16} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={'message ' + m.role}>
                {m.role === 'assistant' && (
                  <span className="message-avatar">
                    <Sparkles size={16} />
                  </span>
                )}
                <div className="message-body">
                  <strong className="message-author">
                    {m.role === 'assistant' ? 'Smart Assistant' : 'Bạn'}
                  </strong>
                  <p>{m.text}</p>
                  {m.assets?.map((id) => {
                    const a = db.assets.find((a) => a.id === id);
                    return (
                      a && (
                        <a
                          className="ai-asset"
                          key={id}
                          href={'#/assets/' + id}
                        >
                          <AssetIcon category={a.category} />
                          <span>
                            <strong>{a.name}</strong>
                            <small>
                              {id} · {a.room} · {assetState(db, a)}
                            </small>
                          </span>
                          <ArrowUpRight size={16} />
                        </a>
                      )
                    );
                  })}
                  {m.action && (
                    <Button
                      secondary
                      onClick={() =>
                        go(
                          m.action === 'draft'
                            ? 'loans/new' +
                                (m.assets?.[0]
                                  ? '?assets=' + m.assets.join(',')
                                  : '')
                            : 'loans?status=' + m.action,
                        )
                      }
                    >
                      {m.action === 'draft'
                        ? 'Mở biểu mẫu mượn'
                        : m.action === 'late'
                          ? 'Xem phiếu quá hạn'
                          : 'Xem phiếu chờ duyệt'}
                      <ArrowRight size={15} />
                    </Button>
                  )}
                  {m.role === 'assistant' && (
                    <small className="ai-source">
                      Nguồn: dữ liệu đang hiển thị ·{' '}
                      {m.at
                        ? new Date(m.at).toLocaleString('vi-VN')
                        : 'Phiên hiện tại'}
                    </small>
                  )}
                </div>
              </div>
            ))}
            {thinking && (
              <div className="thinking">
                <Sparkles size={16} /> Đang kiểm tra dữ liệu…
              </div>
            )}
            <div ref={bottom} />
          </div>
          <form
            className="chat-input"
            onSubmit={async (e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              aria-label="Câu hỏi cho trợ lý"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi trợ lý về thiết bị hoặc việc cần làm…"
              maxLength={1000}
            />
            <button
              disabled={!input.trim() || thinking}
              aria-label="Gửi câu hỏi"
            >
              <Send size={18} />
            </button>
          </form>
          <p className="chat-disclaimer">
            Phản hồi theo kịch bản, không kết nối mô hình AI. Luôn kiểm tra
            trước khi gửi yêu cầu.
          </p>
        </section>
        <aside className="assistant-aside">
          <section className="card padded">
            <span className="overline">CÓ THỂ GIÚP BẠN</span>
            <h3>
              Ít tìm kiếm hơn.
              <br />
              Nhiều thời gian hơn.
            </h3>
            <div className="capability">
              <Search size={18} />
              <div>
                <strong>Tra cứu tài sản</strong>
                <p>Tìm thiết bị và mở hồ sơ liên quan.</p>
              </div>
            </div>
            <div className="capability">
              <Clock size={18} />
              <div>
                <strong>Nhắc việc cần làm</strong>
                <p>Phiếu chờ duyệt và quá hạn trong phạm vi quyền.</p>
              </div>
            </div>
            <div className="capability">
              <Package size={18} />
              <div>
                <strong>Chuẩn bị buổi giảng</strong>
                <p>Gợi ý thiết bị và mở nháp yêu cầu.</p>
              </div>
            </div>
          </section>
          <section className="card assistant-context">
            <h3>Dữ liệu trong phạm vi của bạn</h3>
            <a href="#/assets">
              <span>Thiết bị sẵn sàng</span>
              <strong>
                {db.assets.filter((a) => available(db, a.id)).length}
              </strong>
            </a>
            <a href="#/loans?status=pending">
              <span>Phiếu chờ duyệt</span>
              <strong>
                {loans.filter((l) => l.status === 'Chờ duyệt').length}
              </strong>
            </a>
            <a href="#/loans?status=late">
              <span>Phiếu quá hạn</span>
              <strong>{loans.filter((l) => isOverdue(l)).length}</strong>
            </a>
          </section>
          <div className="assistant-note">
            <CircleHelp size={18} />
            <p>
              Trợ lý đề xuất. Bạn kiểm tra và quyết định. Các thao tác duyệt,
              bàn giao và trả vẫn theo quyền nghiệp vụ.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
