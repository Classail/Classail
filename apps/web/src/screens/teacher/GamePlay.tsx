'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, KeyRound, Maximize, RotateCcw, X } from 'lucide-react';
import {
  GAME_LIMITS,
  GAME_SCORING,
  answerMatches,
  keywordLayout,
  keywordPoints,
  normalizeAnswer,
  type GameDetail,
  type KeywordGameContent,
  type PictureGameContent,
} from '@classail/contracts';
import { useParams } from '@classail/web-core/router';
import { PageShell } from '../../shells';
import {
  Button,
  Card,
  EmptyState,
  SelectField,
  SkelCards,
  TextField,
} from '@classail/ui';
import { P } from '../../routes';
import { useApiQuery } from '@classail/web-core/query';
import { loadGroups } from '../../lib/classGroups';
import { Gate } from './Gate';
import { getGame } from './gameApi';
import { listMyClasses } from './examRoomApi';
import { common, useT } from '@classail/web-core/i18n';
import { gGames } from '@/lib/i18n/messages/g-games';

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
  const t = useT(gGames);
  return (
    <Gate
      state={q.state}
      retry={q.retry}
      apiError={q.error}
      loading={
        <PageShell parent="games" title={t('play.loadingTitle')}>
          <SkelCards n={2} />
        </PageShell>
      }
      error={{ title: t('play.loadFailed') }}
    >
      {q.data &&
        (q.data.valid ? (
          <Play game={q.data} />
        ) : (
          <PageShell
            parent="games"
            title={t('play.loadingTitle')}
            name={q.data.title}
          >
            <EmptyState
              title={t('play.invalidTitle')}
              text={t(
                q.data.issues.length === 1
                  ? 'play.invalidTextOne'
                  : 'play.invalidText',
                { count: q.data.issues.length },
              )}
            />
            <div style={{ marginTop: 12 }}>
              <Button to={P.gameEdit(q.data.id)}>{t('play.openToEdit')}</Button>
            </div>
          </PageShell>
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
  const t = useT(gGames);
  const tc = useT(common);
  const [count, setCount] = useState('2');
  const [names, setNames] = useState<string[]>(
    Array.from({ length: GAME_LIMITS.teams.max }, (_, i) =>
      t('play.teamName', { n: i + 1 }),
    ),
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
        (_, i) => groups[i]?.name || t('play.teamName', { n: i + 1 }),
      ),
    );
  };
  const picked = withGroups.find((c) => c.id === fromClass);
  return (
    <PageShell
      parent="games"
      title={t('play.loadingTitle')}
      name={game.title}
      sub={`${t(`kind.${game.kind}`)} · ${t(game.itemCount === 1 ? 'itemsOne' : 'items', { count: game.itemCount })} · ${t('play.onScreen')}`}
      actions={
        <Button variant="secondary" to={P.gameEdit(game.id)}>
          {tc('action.edit')}
        </Button>
      }
    >
      <Card style={{ padding: 20, display: 'grid', gap: 16, maxWidth: 640 }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <SelectField
            label={t('play.teamsLabel')}
            value={count}
            onChange={(e) => setCount(e.target.value)}
            options={[
              { value: '0', label: t('play.noTeams') },
              ...Array.from(
                {
                  length: GAME_LIMITS.teams.max - GAME_LIMITS.teams.min + 1,
                },
                (_, i) => {
                  const v = GAME_LIMITS.teams.min + i;
                  return {
                    value: String(v),
                    label: t('play.teamCount', { n: v }),
                  };
                },
              ),
            ]}
          />
          <SelectField
            label={t('play.timerLabel')}
            value={timer}
            onChange={(e) => setTimer(e.target.value)}
            options={[
              { value: '0', label: t('play.noTimer') },
              ...[10, 15, 20, 30, 45, 60, 90, 120].map((s) => ({
                value: String(s),
                label: t('play.seconds', { n: s }),
              })),
            ]}
          />
        </div>
        {withGroups.length > 0 && (
          <SelectField
            label={t('play.fromClass')}
            value={fromClass}
            onChange={(e) => pickClassGroups(e.target.value)}
            options={[
              { value: '', label: t('play.fromClassNone') },
              ...withGroups.map((c) => ({
                value: c.id,
                label: t('play.classGroups', {
                  name: c.name,
                  count: c.groups.length,
                }),
              })),
            ]}
          />
        )}
        {picked && picked.groups.length > GAME_LIMITS.teams.max && (
          <p className="sm" style={{ color: 'var(--destructive)' }}>
            {t('play.tooManyGroups', {
              groups: picked.groups.length,
              max: GAME_LIMITS.teams.max,
            })}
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
                label={t('play.teamNameLabel', { n: i + 1 })}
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
          {t('play.rules', {
            correct: GAME_SCORING.correct,
            base: GAME_SCORING.keywordBase,
            perHidden: GAME_SCORING.keywordPerHidden,
          })}
        </p>
        <div>
          <Button
            onClick={() =>
              onStart({
                teams: names.slice(0, n).map((name, i) => ({
                  name: name.trim() || t('play.teamName', { n: i + 1 }),
                  score: 0,
                })),
                timerSeconds: Number(timer),
                opened: [],
                failed: [],
                solved: false,
              })
            }
          >
            {t('play.start')}
          </Button>
        </div>
      </Card>
    </PageShell>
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
  const t = useT(gGames);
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
      : state.teams.map((x, k) =>
          k === team ? { ...x, score: x.score + points } : x,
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
    // Màn chiếu nền tối: `theme-stage` cho nút phẳng nền trong suốt, viền và chữ của Sân khấu.
    <div
      className="theme-stage"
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
            {t('play.progress', {
              kind: t(`kind.${game.kind}`),
              opened: state.opened.length,
              total,
            })}
            {content.kind === 'KEYWORD' && content.hint
              ? ` · ${t('play.hint', { hint: content.hint })}`
              : ''}
          </div>
        </div>
        {!state.solved && (
          <Button
            variant="primary"
            icon={KeyRound}
            onClick={() => setOverlay({ type: 'keyword' })}
          >
            {t('play.guessKeyword')}
          </Button>
        )}
        <Button
          variant="secondary"
          icon={RotateCcw}
          onClick={() => {
            if (window.confirm(t('play.restartConfirm'))) onChange(null);
          }}
        >
          {t('play.restart')}
        </Button>
        <Button
          variant="secondary"
          icon={Maximize}
          iconOnly
          aria-label={t('play.fullscreen')}
          onClick={fullscreen}
        />
        <Button
          variant="secondary"
          icon={X}
          iconOnly
          aria-label={t('play.exit')}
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
              {t('play.solved', { keyword: content.keyword })}
            </div>
          )}
        </main>
        {state.teams.length > 0 && (
          <aside style={{ display: 'grid', gap: 8 }}>
            {[...state.teams]
              .map((x, i) => ({ ...x, i }))
              .sort((a, b) => b.score - a.score)
              .map((x) => (
                <div
                  key={x.i}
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
                  <span>{x.name}</span>
                  <span style={{ color: LIME }}>{x.score}</span>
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
  const t = useT(gGames);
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
              aria-label={t(open ? 'play.rowAriaOpen' : 'play.rowAria', {
                n: i + 1,
              })}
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
  const t = useT(gGames);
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
              ? t('play.pictureSolvedAlt', { keyword: content.keyword })
              : t('play.pictureHiddenAlt')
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
              aria-label={t('play.tileAria', { n: i + 1 })}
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
      {teams.map((team, i) => (
        <Button
          key={i}
          size="lg"
          variant="secondary"
          icon={Check}
          onClick={() => onPick(i)}
        >
          {team.name}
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
  const t = useT(gGames);
  const [left, setLeft] = useState(timerSeconds);
  const [showAnswer, setShowAnswer] = useState(false);
  useEffect(() => {
    if (!timerSeconds) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const remain = Math.max(
        0,
        timerSeconds - Math.floor((Date.now() - started) / 1000),
      );
      setLeft(remain);
      if (remain === 0) clearInterval(timer);
    }, 200);
    return () => clearInterval(timer);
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
        {t('play.questionHead', {
          n: number,
          count: normalizeAnswer(answer).length,
        })}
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
        <TeamButtons
          teams={teams}
          label={t('play.correct')}
          onPick={onCorrect}
        />
        <Button size="lg" variant="secondary" icon={X} onClick={onWrong}>
          {t('play.wrong')}
        </Button>
        <Button
          size="lg"
          variant="soft"
          onClick={() => setShowAnswer(!showAnswer)}
        >
          {showAnswer ? t('play.hideAnswer') : t('play.showAnswer')}
        </Button>
        <Button size="lg" variant="secondary" onClick={onClose}>
          {t('play.skip')}
        </Button>
      </div>
      {teams.length > 0 && <p style={{ color: MUTED }}>{t('play.pickTeam')}</p>}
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
  const t = useT(gGames);
  const tc = useT(common);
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
        {t('play.keywordHead', { points })}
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
          aria-label={t('play.guessAria')}
          placeholder={t('play.guessPlaceholder')}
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
        <Button
          size="lg"
          type="submit"
          variant={result === 'right' ? 'secondary' : 'primary'}
          disabled={!guess.trim()}
        >
          {t('play.check')}
        </Button>
      </form>
      {result === 'wrong' && (
        <div style={{ color: '#FF6B5B', fontSize: 36, fontWeight: 600 }}>
          {t('play.notRight')}
        </div>
      )}
      {result === 'right' && (
        <div style={{ color: LIME, fontSize: 36, fontWeight: 600 }}>
          {teams.length > 0 ? t('play.rightWhichTeam') : t('play.right')}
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
          <TeamButtons
            teams={teams}
            label={t('play.revealAll')}
            onPick={onSolve}
          />
        )}
        <Button size="lg" variant="secondary" onClick={onClose}>
          {tc('action.close')}
        </Button>
      </div>
      <p style={{ color: MUTED }}>{t('play.keywordHelp')}</p>
    </Overlay>
  );
}
