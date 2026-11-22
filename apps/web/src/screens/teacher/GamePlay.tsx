'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, KeyRound, Maximize, RotateCcw, X } from 'lucide-react';
import {
  GAME_KIND_LABELS,
  GAME_LIMITS,
  GAME_SCORING,
  answerMatches,
  keywordLayout,
  keywordPoints,
  normalizeAnswer,
  type GameDetail,
  type KeywordGameContent,
  type PictureGameContent,
} from '@aquora/contracts';
import { useParams } from '@/lib/router';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  EmptyState,
  SelectField,
  SkelCards,
  TextField,
} from '../../ui';
import { P } from '../../routes';
import { useApiQuery } from '../../lib/query';
import { loadGroups } from '../../lib/classGroups';
import { Gate } from './Gate';
import { getGame } from './gameApi';
import { listMyClasses } from './examRoomApi';

const STAGE = '#0C0C14';
const LIME = '#C6FF3D';
const AMBER = '#FFC53D';
const MUTED = '#B9B4D6';

interface Team {
  name: string;
  score: number;
}

/** Tiến độ một lượt chơi, chỉ lưu trên máy trình chiếu (RB-86). */
interface PlayState {
  teams: Team[];
  timerSeconds: number;
  opened: number[];
  failed: number[];
  solved: boolean;
}

const storeKey = (g: GameDetail) => `aq-game-play:${g.id}:${g.updatedAt}`;
function loadState(g: GameDetail): PlayState | null {
  try {
    const raw = localStorage.getItem(storeKey(g));
    return raw ? (JSON.parse(raw) as PlayState) : null;
  } catch {
    return null;
  }
}
function saveState(g: GameDetail, s: PlayState | null) {
  try {
    if (s) localStorage.setItem(storeKey(g), JSON.stringify(s));
    else localStorage.removeItem(storeKey(g));
  } catch {
    // Trình duyệt chặn lưu trữ: lượt chơi vẫn chạy, chỉ mất khi tải lại trang.
  }
}

/**
 * Trình chiếu trò chơi lớp học (F42, F43; BRD v1.0 RB-86, NFR-16). Giảng viên chọn hàng hay ô, đọc câu hỏi, bấm Đúng
 * để mở và cộng điểm cho đội; đoán từ khoá bất kỳ lúc nào. Không gọi máy chủ trong lúc chơi; tiến độ lưu ở
 * localStorage theo trò chơi và lần sửa cuối, tải lại trang vẫn tiếp tục.
 */
export default function GamePlay() {
  const { gameId = '' } = useParams<{ gameId: string }>();
  const q = useApiQuery(['game-play', gameId], () => getGame(gameId));
  return (
    <Gate
      state={q.state}
      retry={q.retry}
      loading={
        <TeacherShell active="Trò chơi" title="Trình chiếu">
          <SkelCards n={2} />
        </TeacherShell>
      }
      error={{ title: 'Không tải được trò chơi' }}
    >
      {q.data &&
        (q.data.valid ? (
          <Play game={q.data} />
        ) : (
          <TeacherShell active="Trò chơi" title={q.data.title}>
            <EmptyState
              title="Trò chơi chưa hợp lệ"
              text={`Còn ${q.data.issues.length} lỗi cần sửa trước khi trình chiếu.`}
            />
            <div style={{ marginTop: 12 }}>
              <Button to={P.gameEdit(q.data.id)}>Mở để sửa</Button>
            </div>
          </TeacherShell>
        ))}
    </Gate>
  );
}

function Play({ game }: { game: GameDetail }) {
  const [state, setState] = useState<PlayState | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setState(loadState(game));
    setReady(true);
  }, [game]);

  const update = useCallback(
    (next: PlayState | null) => {
      setState(next);
      saveState(game, next);
    },
    [game],
  );

  if (!ready) return null;
  return state ? (
    <Board game={game} state={state} onChange={update} />
  ) : (
    <Setup game={game} onStart={update} />
  );
}

function Setup({
  game,
  onStart,
}: {
  game: GameDetail;
  onStart: (s: PlayState) => void;
}) {
  const [count, setCount] = useState('2');
  const [names, setNames] = useState<string[]>(
    Array.from({ length: GAME_LIMITS.teams.max }, (_, i) => `Đội ${i + 1}`),
  );
  const [timer, setTimer] = useState('30');
  const [fromClass, setFromClass] = useState('');
  const n = Number(count);
  // Nhóm đã chia ở trang lớp (F49, RB-94) lưu trên máy này; lớp nào có từ 2 nhóm thì lấy tên nhóm làm tên đội.
  const classes = useApiQuery(['game-team-classes'], () => listMyClasses());
  const withGroups = (classes.data?.data ?? [])
    .map((c) => ({ id: c.id, name: c.name, groups: loadGroups(c.id) }))
    .filter((c) => c.groups.length >= GAME_LIMITS.teams.min);
  const pickClassGroups = (classId: string) => {
    setFromClass(classId);
    const groups = withGroups.find((c) => c.id === classId)?.groups;
    if (!groups) return;
    setCount(String(Math.min(groups.length, GAME_LIMITS.teams.max)));
    setNames(
      Array.from(
        { length: GAME_LIMITS.teams.max },
        (_, i) => groups[i]?.name || `Đội ${i + 1}`,
      ),
    );
  };
  const picked = withGroups.find((c) => c.id === fromClass);
  return (
    <TeacherShell
      active="Trò chơi"
      title={game.title}
      sub={`${GAME_KIND_LABELS[game.kind]} · ${game.itemCount} câu · chiếu lên màn hình lớp`}
      actions={
        <Button variant="secondary" to={P.gameEdit(game.id)}>
          Sửa
        </Button>
      }
    >
      <Card style={{ padding: 20, display: 'grid', gap: 16, maxWidth: 640 }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <SelectField
            label="Chơi theo đội"
            value={count}
            onChange={(e) => setCount(e.target.value)}
            options={[
              { value: '0', label: 'Không chia đội' },
              ...Array.from(
                {
                  length: GAME_LIMITS.teams.max - GAME_LIMITS.teams.min + 1,
                },
                (_, i) => {
                  const v = GAME_LIMITS.teams.min + i;
                  return { value: String(v), label: `${v} đội` };
                },
              ),
            ]}
          />
          <SelectField
            label="Đếm giờ mỗi câu"
            value={timer}
            onChange={(e) => setTimer(e.target.value)}
            options={[
              { value: '0', label: 'Không đếm' },
              ...[10, 15, 20, 30, 45, 60, 90, 120].map((s) => ({
                value: String(s),
                label: `${s} giây`,
              })),
            ]}
          />
        </div>
        {withGroups.length > 0 && (
          <SelectField
            label="Lấy đội từ nhóm đã chia của lớp"
            value={fromClass}
            onChange={(e) => pickClassGroups(e.target.value)}
            options={[
              { value: '', label: 'Không, tự đặt tên đội' },
              ...withGroups.map((c) => ({
                value: c.id,
                label: `${c.name} · ${c.groups.length} nhóm`,
              })),
            ]}
          />
        )}
        {picked && picked.groups.length > GAME_LIMITS.teams.max && (
          <p className="sm" style={{ color: 'var(--destructive)' }}>
            Lớp chia {picked.groups.length} nhóm, trò chơi tối đa{' '}
            {GAME_LIMITS.teams.max} đội: chỉ lấy {GAME_LIMITS.teams.max} nhóm
            đầu. Chia lại ít nhóm hơn ở trang lớp nếu cần.
          </p>
        )}
        {n > 0 && (
          <div
            style={{
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
            }}
          >
            {names.slice(0, n).map((name, i) => (
              <TextField
                key={i}
                label={`Tên đội ${i + 1}`}
                value={name}
                maxLength={40}
                onChange={(e) =>
                  setNames(names.map((x, k) => (k === i ? e.target.value : x)))
                }
              />
            ))}
          </div>
        )}
        <p className="sm muted">
          Trả lời đúng một câu: +{GAME_SCORING.correct} điểm. Đoán đúng từ khoá:
          +{GAME_SCORING.keywordBase} và thêm {GAME_SCORING.keywordPerHidden}{' '}
          cho mỗi hàng hay ô chưa mở. Phím tắt khi chơi: số để chọn câu, K đoán
          từ khoá, F toàn màn hình, Esc đóng.
        </p>
        <div>
          <Button
            onClick={() =>
              onStart({
                teams: names.slice(0, n).map((name, i) => ({
                  name: name.trim() || `Đội ${i + 1}`,
                  score: 0,
                })),
                timerSeconds: Number(timer),
                opened: [],
                failed: [],
                solved: false,
              })
            }
          >
            Bắt đầu chơi
          </Button>
        </div>
      </Card>
    </TeacherShell>
  );
}

type Overlay = { type: 'question'; index: number } | { type: 'keyword' } | null;

function Board({
  game,
  state,
  onChange,
}: {
  game: GameDetail;
  state: PlayState;
  onChange: (s: PlayState | null) => void;
}) {
  const [overlay, setOverlay] = useState<Overlay>(null);
  const total = game.itemCount;
  const hidden = total - state.opened.length;

  const fullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') setOverlay(null);
      else if (e.key === 'f' || e.key === 'F') fullscreen();
      else if ((e.key === 'k' || e.key === 'K') && !state.solved) {
        // Chặn mặc định để chữ "k" không rơi vào ô nhập từ khoá vừa mở.
        e.preventDefault();
        setOverlay({ type: 'keyword' });
      } else if (/^[1-9]$/.test(e.key) && !overlay && !state.solved) {
        e.preventDefault();
        const i = Number(e.key) - 1;
        if (i < total && !state.opened.includes(i))
          setOverlay({ type: 'question', index: i });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen, overlay, state, total]);

  const award = (team: number | null, points: number) =>
    team === null
      ? state.teams
      : state.teams.map((t, k) =>
          k === team ? { ...t, score: t.score + points } : t,
        );

  const answerCorrect = (index: number, team: number | null) => {
    onChange({
      ...state,
      opened: [...state.opened, index],
      failed: state.failed.filter((x) => x !== index),
      teams: award(team, GAME_SCORING.correct),
    });
    setOverlay(null);
  };
  const answerWrong = (index: number) => {
    onChange({
      ...state,
      failed: state.failed.includes(index)
        ? state.failed
        : [...state.failed, index],
    });
    setOverlay(null);
  };
  const solve = (team: number | null) => {
    onChange({
      ...state,
      solved: true,
      opened: Array.from({ length: total }, (_, i) => i),
      teams: award(team, keywordPoints(hidden)),
    });
    setOverlay(null);
  };

  const content = game.content;
  const question =
    overlay?.type === 'question'
      ? content.kind === 'KEYWORD'
        ? content.rows[overlay.index]
        : content.tiles[overlay.index]
      : null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        background: STAGE,
        color: '#fff',
        display: 'grid',
        gridTemplateRows: 'auto 1fr',
        padding: 'clamp(12px, 2vw, 32px)',
        gap: 16,
        overflow: 'auto',
      }}
    >
      <header
        style={{
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ flex: 1, minWidth: 200 }}>
          <div
            style={{ fontSize: 'clamp(24px, 2.6vw, 44px)', fontWeight: 600 }}
          >
            {game.title}
          </div>
          <div style={{ color: MUTED, fontSize: 'clamp(16px, 1.4vw, 24px)' }}>
            {GAME_KIND_LABELS[game.kind]} · đã mở {state.opened.length}/{total}
            {content.kind === 'KEYWORD' && content.hint
              ? ` · Gợi ý: ${content.hint}`
              : ''}
          </div>
        </div>
        {!state.solved && (
          <Button
            variant="dark"
            icon={KeyRound}
            onClick={() => setOverlay({ type: 'keyword' })}
          >
            Đoán từ khoá
          </Button>
        )}
        <Button
          variant="dark"
          icon={RotateCcw}
          onClick={() => {
            if (window.confirm('Chơi lại từ đầu? Điểm các đội về 0.'))
              onChange(null);
          }}
        >
          Chơi lại
        </Button>
        <Button
          variant="dark"
          icon={Maximize}
          iconOnly
          aria-label="Toàn màn hình"
          onClick={fullscreen}
        />
        <Button
          variant="dark"
          icon={X}
          iconOnly
          aria-label="Thoát trình chiếu"
          to={P.games}
        />
      </header>

      <div
        style={{
          display: 'grid',
          gap: 24,
          gridTemplateColumns:
            state.teams.length > 0
              ? 'minmax(0, 1fr) minmax(200px, 280px)'
              : '1fr',
          alignItems: 'start',
        }}
      >
        <main style={{ display: 'grid', placeItems: 'center', minWidth: 0 }}>
          {content.kind === 'KEYWORD' ? (
            <KeywordBoard
              content={content}
              state={state}
              onPick={(i) => setOverlay({ type: 'question', index: i })}
            />
          ) : (
            <PictureBoard
              content={content}
              imageUrl={game.imageUrl}
              state={state}
              onPick={(i) => setOverlay({ type: 'question', index: i })}
            />
          )}
          {state.solved && (
            <div
              role="status"
              style={{
                marginTop: 24,
                padding: '12px 32px',
                borderRadius: 999,
                background: LIME,
                color: STAGE,
                fontSize: 'clamp(28px, 3.5vw, 56px)',
                fontWeight: 600,
              }}
            >
              Từ khoá: {content.keyword}
            </div>
          )}
        </main>
        {state.teams.length > 0 && (
          <aside style={{ display: 'grid', gap: 8 }}>
            {[...state.teams]
              .map((t, i) => ({ ...t, i }))
              .sort((a, b) => b.score - a.score)
              .map((t) => (
                <div
                  key={t.i}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '10px 14px',
                    borderRadius: 14,
                    background: 'rgba(255,255,255,.08)',
                    fontSize: 'clamp(18px, 1.6vw, 28px)',
                    fontWeight: 600,
                  }}
                >
                  <span>{t.name}</span>
                  <span style={{ color: LIME }}>{t.score}</span>
                </div>
              ))}
          </aside>
        )}
      </div>

      {overlay?.type === 'question' && question && (
        <QuestionPanel
          number={overlay.index + 1}
          question={question.question}
          answer={question.answer}
          timerSeconds={state.timerSeconds}
          teams={state.teams}
          onCorrect={(team) => answerCorrect(overlay.index, team)}
          onWrong={() => answerWrong(overlay.index)}
          onClose={() => setOverlay(null)}
        />
      )}
      {overlay?.type === 'keyword' && (
        <KeywordPanel
          accepted={
            content.kind === 'KEYWORD'
              ? [content.keyword]
              : [content.keyword, ...content.alternatives]
          }
          points={keywordPoints(hidden)}
          teams={state.teams}
          onSolve={solve}
          onClose={() => setOverlay(null)}
        />
      )}
    </div>
  );
}

function KeywordBoard({
  content,
  state,
  onPick,
}: {
  content: KeywordGameContent;
  state: PlayState;
  onPick: (i: number) => void;
}) {
  const layout = useMemo(() => keywordLayout(content), [content]);
  const size = `clamp(28px, ${Math.min(5, 70 / (layout.columns + 2))}vw, 64px)`;
  return (
    <div style={{ display: 'grid', gap: 6, maxWidth: '100%' }}>
      {layout.rows.map((r, i) => {
        const open = state.opened.includes(i);
        const failed = state.failed.includes(i);
        return (
          <div
            key={i}
            style={{
              display: 'grid',
              gridTemplateColumns: `${size} repeat(${layout.columns}, ${size})`,
              gap: 6,
              alignItems: 'center',
            }}
          >
            <button
              type="button"
              onClick={() => !open && !state.solved && onPick(i)}
              disabled={open || state.solved}
              aria-label={`Hàng ${i + 1}${open ? ', đã mở' : ''}`}
              style={{
                height: size,
                borderRadius: 999,
                border: 'none',
                fontWeight: 600,
                fontSize: `calc(${size} * 0.45)`,
                cursor: open || state.solved ? 'default' : 'pointer',
                background: open ? LIME : failed ? '#FF6B5B' : AMBER,
                color: STAGE,
              }}
            >
              {i + 1}
            </button>
            {Array.from({ length: layout.columns }, (_, c) => {
              const at = c - r.offset;
              const letter = r.letters[at];
              if (letter === undefined) return <span key={c} />;
              const isKey = c === layout.keyColumn;
              return (
                <div
                  key={c}
                  style={{
                    height: size,
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: 8,
                    fontWeight: 600,
                    fontSize: `calc(${size} * 0.55)`,
                    background: open
                      ? isKey
                        ? AMBER
                        : '#fff'
                      : isKey
                        ? 'rgba(255,197,61,.25)'
                        : 'rgba(255,255,255,.12)',
                    border: isKey ? `3px solid ${AMBER}` : 'none',
                    color: STAGE,
                  }}
                >
                  {open ? letter : ''}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function PictureBoard({
  content,
  imageUrl,
  state,
  onPick,
}: {
  content: PictureGameContent;
  imageUrl: string | null;
  state: PlayState;
  onPick: (i: number) => void;
}) {
  // Khung ôm sát ảnh (không co ảnh bằng object-fit) để lưới ô che trùng đúng ảnh, kể cả ảnh dọc (RB-85).
  return (
    <div
      style={{
        position: 'relative',
        display: 'inline-block',
        maxWidth: 'min(100%, 1100px)',
        borderRadius: 16,
        overflow: 'hidden',
        background: '#000',
        lineHeight: 0,
      }}
    >
      {imageUrl && (
        <img
          src={imageUrl}
          alt={
            state.solved
              ? `Bức tranh: ${content.keyword}`
              : 'Bức tranh đang bị che'
          }
          style={{
            display: 'block',
            width: 'auto',
            height: 'auto',
            maxWidth: '100%',
            maxHeight: '72vh',
          }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          gridTemplateColumns: `repeat(${content.cols}, 1fr)`,
          gridTemplateRows: `repeat(${content.rows}, 1fr)`,
          // Không có khe giữa các ô: ô chưa lật phải che kín ảnh (RB-85); viền vẽ bằng border của từng ô.
          gap: 0,
        }}
      >
        {content.tiles.map((_, i) => {
          const open = state.opened.includes(i);
          const failed = state.failed.includes(i);
          return open ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              onClick={() => !state.solved && onPick(i)}
              aria-label={`Ô ${i + 1}`}
              style={{
                border: `3px solid ${STAGE}`,
                borderRadius: 0,
                background: failed ? '#5A2330' : '#2B2340',
                color: failed ? '#FF6B5B' : AMBER,
                fontWeight: 600,
                fontSize: 'clamp(24px, 4vw, 64px)',
                cursor: 'pointer',
              }}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(12,12,20,.92)',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
      }}
    >
      <div
        style={{
          width: 'min(1100px, 100%)',
          display: 'grid',
          gap: 24,
          textAlign: 'center',
        }}
      >
        {children}
      </div>
    </div>
  );
}

function TeamButtons({
  teams,
  label,
  onPick,
}: {
  teams: Team[];
  label: string;
  onPick: (team: number | null) => void;
}) {
  if (teams.length === 0)
    return (
      <Button
        size="lg"
        variant="success"
        icon={Check}
        onClick={() => onPick(null)}
      >
        {label}
      </Button>
    );
  return (
    <>
      {teams.map((t, i) => (
        <Button
          key={i}
          size="lg"
          variant="success"
          icon={Check}
          onClick={() => onPick(i)}
        >
          {t.name}
        </Button>
      ))}
    </>
  );
}

function QuestionPanel({
  number,
  question,
  answer,
  timerSeconds,
  teams,
  onCorrect,
  onWrong,
  onClose,
}: {
  number: number;
  question: string;
  answer: string;
  timerSeconds: number;
  teams: Team[];
  onCorrect: (team: number | null) => void;
  onWrong: () => void;
  onClose: () => void;
}) {
  const [left, setLeft] = useState(timerSeconds);
  const [showAnswer, setShowAnswer] = useState(false);
  useEffect(() => {
    if (!timerSeconds) return;
    const started = Date.now();
    const t = setInterval(() => {
      const remain = Math.max(
        0,
        timerSeconds - Math.floor((Date.now() - started) / 1000),
      );
      setLeft(remain);
      if (remain === 0) clearInterval(t);
    }, 200);
    return () => clearInterval(t);
  }, [timerSeconds]);
  return (
    <Overlay>
      <div
        style={{
          color: AMBER,
          fontSize: 'clamp(22px, 2vw, 36px)',
          fontWeight: 600,
        }}
      >
        Câu {number} · {normalizeAnswer(answer).length} chữ
        {timerSeconds > 0 && (
          <span style={{ color: left <= 5 ? '#FF6B5B' : LIME }}>
            {' '}
            · {left}s
          </span>
        )}
      </div>
      <div
        style={{
          fontSize: 'clamp(32px, 3.6vw, 64px)',
          fontWeight: 600,
          lineHeight: 1.25,
          whiteSpace: 'pre-wrap',
        }}
      >
        {question}
      </div>
      {showAnswer && (
        <div
          style={{
            fontSize: 'clamp(28px, 3vw, 52px)',
            color: LIME,
            fontWeight: 600,
          }}
        >
          {answer}
        </div>
      )}
      <div
        style={{
          display: 'flex',
          gap: 12,
          justifyContent: 'center',
          flexWrap: 'wrap',
        }}
      >
        <TeamButtons teams={teams} label="Đúng" onPick={onCorrect} />
        <Button size="lg" variant="danger" icon={X} onClick={onWrong}>
          Sai
        </Button>
        <Button
          size="lg"
          variant="dark"
          onClick={() => setShowAnswer(!showAnswer)}
        >
          {showAnswer ? 'Ẩn đáp án' : 'Xem đáp án'}
        </Button>
        <Button size="lg" variant="dark" onClick={onClose}>
          Bỏ qua
        </Button>
      </div>
      {teams.length > 0 && (
        <p style={{ color: MUTED }}>
          Bấm tên đội trả lời đúng để mở và cộng điểm.
        </p>
      )}
    </Overlay>
  );
}

function KeywordPanel({
  accepted,
  points,
  teams,
  onSolve,
  onClose,
}: {
  accepted: string[];
  points: number;
  teams: Team[];
  onSolve: (team: number | null) => void;
  onClose: () => void;
}) {
  const [guess, setGuess] = useState('');
  const [result, setResult] = useState<'right' | 'wrong' | null>(null);
  return (
    <Overlay>
      <div
        style={{
          color: AMBER,
          fontSize: 'clamp(22px, 2vw, 36px)',
          fontWeight: 600,
        }}
      >
        Đoán từ khoá · đúng được {points} điểm
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setResult(answerMatches(guess, accepted) ? 'right' : 'wrong');
        }}
        style={{
          display: 'flex',
          gap: 12,
          justifyContent: 'center',
          flexWrap: 'wrap',
        }}
      >
        <input
          autoFocus
          className="input"
          aria-label="Từ khoá đội đoán"
          placeholder="Gõ từ khoá đội đoán"
          value={guess}
          onChange={(e) => {
            setGuess(e.target.value);
            setResult(null);
          }}
          style={{
            fontSize: 28,
            minWidth: 'min(520px, 100%)',
            textAlign: 'center',
          }}
        />
        <Button size="lg" type="submit" disabled={!guess.trim()}>
          Kiểm tra
        </Button>
      </form>
      {result === 'wrong' && (
        <div style={{ color: '#FF6B5B', fontSize: 36, fontWeight: 600 }}>
          Chưa đúng
        </div>
      )}
      {result === 'right' && (
        <div style={{ color: LIME, fontSize: 36, fontWeight: 600 }}>
          Chính xác!{teams.length > 0 ? ' Đội nào đoán?' : ''}
        </div>
      )}
      <div
        style={{
          display: 'flex',
          gap: 12,
          justifyContent: 'center',
          flexWrap: 'wrap',
        }}
      >
        {result === 'right' && (
          <TeamButtons teams={teams} label="Mở toàn bộ" onPick={onSolve} />
        )}
        <Button size="lg" variant="dark" onClick={onClose}>
          Đóng
        </Button>
      </div>
      <p style={{ color: MUTED }}>
        Gõ từ khoá đội đọc to rồi bấm Kiểm tra; dấu và khoảng trắng không tính.
      </p>
    </Overlay>
  );
}
