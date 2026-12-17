'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Play, Save, Trash2 } from 'lucide-react';
import {
  GAME_LIMITS,
  keywordLayout,
  letterPositions,
  normalizeAnswer,
  resolveKeyIndex,
  validateGame,
  type GameContent,
  type GameDetail,
  type GameIssue,
  type KeywordGameContent,
  type PictureGameContent,
} from '@classail/contracts';
import { useNavigate, useParams } from '@classail/web-core/router';
import { TeacherShell } from '../../shells';
import {
  Button,
  Card,
  Notice,
  SelectField,
  SkelCards,
  TextArea,
  TextField,
  toast,
} from '@classail/ui';
import { P } from '../../routes';
import { errorMessage } from '@classail/web-core/api';
import { useApiQuery } from '@classail/web-core/query';
import { Gate } from './Gate';
import {
  deleteGame,
  getGame,
  putGameImage,
  removeGameImage,
  updateGame,
} from './gameApi';
import { common, tr, useT } from '@classail/web-core/i18n';
import { gGames } from '@/lib/i18n/messages/g-games';
import { useContractMessage } from '@/lib/i18n/messages/g-contract';

// Câu lỗi lấy từ validateGame (tiếng Việt); nơi hiện dịch qua useContractMessage.
const issueAt = (issues: GameIssue[], path: string) =>
  issues.find((i) => i.path === path)?.message;

/**
 * Soạn trò chơi lớp học (F42 Ô chữ từ khoá, F43 Lật tranh; BRD v1.0 RB-83 đến RB-85). Lỗi kiểm ngay trên máy bằng
 * validateGame (cùng hàm máy chủ dùng); bản nháp lưu được khi còn lỗi, chỉ trình chiếu khi hợp lệ (RB-86).
 */
export default function GameEditor() {
  const { gameId = '' } = useParams<{ gameId: string }>();
  const q = useApiQuery(['game', gameId], () => getGame(gameId));
  const t = useT(gGames);
  return (
    <Gate
      state={q.state}
      retry={q.retry}
      apiError={q.error}
      loading={
        <TeacherShell active="games" title={t('editor.loadingTitle')}>
          <SkelCards n={3} />
        </TeacherShell>
      }
      error={{ title: t('editor.loadFailed') }}
    >
      {q.data && <Editor initial={q.data} />}
    </Gate>
  );
}

function Editor({ initial }: { initial: GameDetail }) {
  const navigate = useNavigate();
  const t = useT(gGames);
  const tc = useT(common);
  const cm = useContractMessage();
  const [game, setGame] = useState(initial);
  const [title, setTitle] = useState(initial.title);
  const [content, setContent] = useState<GameContent>(initial.content);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const hasImage = game.imageUrl !== null;
  const issues = useMemo(
    () =>
      validateGame(title, content, {
        hasImage: content.kind === 'PICTURE' ? hasImage : undefined,
      }),
    [title, content, hasImage],
  );

  const change = (next: GameContent) => {
    setContent(next);
    setDirty(true);
  };

  const save = async () => {
    if (busy) return null;
    setBusy(true);
    try {
      const saved = await updateGame(game.id, { title, content });
      setGame(saved);
      setDirty(false);
      toast(
        tr(gGames, saved.valid ? 'editor.savedReady' : 'editor.savedDraft'),
      );
      return saved;
    } catch (e) {
      toast(errorMessage(e, tr(gGames, 'editor.saveFailed')));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const play = async () => {
    const saved = dirty ? await save() : game;
    if (saved?.valid) navigate(P.gamePlay(game.id));
  };

  const remove = async () => {
    if (
      !window.confirm(tr(gGames, 'editor.deleteConfirm', { title: game.title }))
    )
      return;
    try {
      await deleteGame(game.id);
      navigate(P.games);
    } catch (e) {
      toast(errorMessage(e, tr(gGames, 'editor.deleteFailed')));
    }
  };

  return (
    <TeacherShell
      active="games"
      title={title || t(`kind.${content.kind}`)}
      sub={`${t(`kind.${content.kind}`)} · ${issues.length ? t(issues.length === 1 ? 'editor.issuesLeftOne' : 'editor.issuesLeft', { count: issues.length }) : t('editor.valid')}${dirty ? ` · ${t('editor.unsaved')}` : ''}`}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            variant="ghost"
            icon={Trash2}
            iconOnly
            aria-label={t('editor.deleteLabel')}
            onClick={() => void remove()}
          />
          <Button
            variant="secondary"
            icon={Save}
            onClick={() => void save()}
            disabled={busy || !dirty}
          >
            {tc('action.save')}
          </Button>
          <Button
            icon={Play}
            onClick={() => void play()}
            disabled={busy || issues.length > 0}
          >
            {t('editor.present')}
          </Button>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 16 }}>
        <Card style={{ padding: 20 }}>
          <TextField
            label={t('editor.titleLabel')}
            value={title}
            maxLength={GAME_LIMITS.titleMaxLength}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
            error={cm(issueAt(issues, 'title'))}
          />
        </Card>
        {content.kind === 'KEYWORD' ? (
          <KeywordEditor content={content} issues={issues} onChange={change} />
        ) : (
          <PictureEditor
            game={game}
            content={content}
            issues={issues}
            onChange={change}
            onImage={setGame}
          />
        )}
        {issues.length > 0 && (
          <Notice tone="warning" title={t('editor.notReadyTitle')}>
            {t(
              issues.length === 1
                ? 'editor.notReadyTextOne'
                : 'editor.notReadyText',
              { count: issues.length },
            )}
          </Notice>
        )}
      </div>
    </TeacherShell>
  );
}

function KeywordEditor({
  content,
  issues,
  onChange,
}: {
  content: KeywordGameContent;
  issues: GameIssue[];
  onChange: (c: KeywordGameContent) => void;
}) {
  const t = useT(gGames);
  const cm = useContractMessage();
  const key = normalizeAnswer(content.keyword);

  // Số hàng theo số chữ của từ khoá (RB-84): thêm hàng trống hoặc bỏ hàng cuối khi đổi từ khoá.
  const setKeyword = (keyword: string) => {
    const n = normalizeAnswer(keyword).length;
    const valid = n >= GAME_LIMITS.keyword.min && n <= GAME_LIMITS.keyword.max;
    const rows = valid
      ? Array.from(
          { length: n },
          (_, i) =>
            content.rows[i] ?? { question: '', answer: '', keyIndex: null },
        )
      : content.rows;
    onChange({ ...content, keyword, rows });
  };

  const setRow = (i: number, patch: Partial<KeywordGameContent['rows'][0]>) =>
    onChange({
      ...content,
      rows: content.rows.map((r, k) => (k === i ? { ...r, ...patch } : r)),
    });

  const preview = useMemo(() => {
    try {
      return validateGame('x', content).length === 0
        ? keywordLayout(content)
        : null;
    } catch {
      return null;
    }
  }, [content]);

  return (
    <>
      <Card style={{ padding: 20, display: 'grid', gap: 16 }}>
        <div
          style={{
            display: 'grid',
            gap: 16,
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          }}
        >
          <TextField
            label={t('editor.keywordLabel')}
            placeholder={t('editor.keywordPlaceholder')}
            value={content.keyword}
            maxLength={GAME_LIMITS.answerRawMaxLength}
            onChange={(e) => setKeyword(e.target.value)}
            hint={
              key
                ? t('editor.keywordUsed', { key, count: key.length })
                : t('editor.keywordRule', {
                    min: GAME_LIMITS.keyword.min,
                    max: GAME_LIMITS.keyword.max,
                  })
            }
            error={cm(issueAt(issues, 'keyword') ?? issueAt(issues, 'rows'))}
          />
          <TextField
            label={t('editor.hintLabel')}
            value={content.hint}
            maxLength={GAME_LIMITS.keyword.hintMaxLength}
            onChange={(e) => onChange({ ...content, hint: e.target.value })}
            error={cm(issueAt(issues, 'hint'))}
          />
        </div>
      </Card>

      {content.rows.map((row, i) => {
        const letter = key[i];
        const positions = letter ? letterPositions(row.answer, letter) : [];
        const chosen = letter ? resolveKeyIndex(row, letter) : null;
        const ans = normalizeAnswer(row.answer);
        return (
          <Card key={i} style={{ padding: 16, display: 'grid', gap: 12 }}>
            <h3 className="h3">
              {t('editor.row', { n: i + 1 })}
              {letter && (
                <span className="muted" style={{ fontWeight: 500 }}>
                  {' '}
                  · {t('editor.rowContains', { letter })}
                </span>
              )}
            </h3>
            <TextArea
              label={t('editor.question')}
              rows={2}
              value={row.question}
              maxLength={GAME_LIMITS.questionMaxLength}
              onChange={(e) => setRow(i, { question: e.target.value })}
              error={cm(issueAt(issues, `rows.${i}.question`))}
            />
            <div
              style={{
                display: 'grid',
                gap: 12,
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              }}
            >
              <TextField
                label={t('editor.answer')}
                value={row.answer}
                maxLength={GAME_LIMITS.answerRawMaxLength}
                onChange={(e) =>
                  setRow(i, { answer: e.target.value, keyIndex: null })
                }
                hint={
                  ans
                    ? t('editor.answerCells', {
                        answer: ans,
                        count: ans.length,
                      })
                    : undefined
                }
                error={cm(issueAt(issues, `rows.${i}.answer`))}
              />
              {positions.length > 1 && (
                <SelectField
                  label={t('editor.letterAt', { letter })}
                  value={String(chosen ?? positions[0])}
                  onChange={(e) =>
                    setRow(i, { keyIndex: Number(e.target.value) })
                  }
                  options={positions.map((p) => ({
                    value: String(p),
                    label: t('editor.letterPosition', {
                      n: p + 1,
                      word: `${ans.slice(0, p)}[${letter}]${ans.slice(p + 1)}`,
                    }),
                  }))}
                />
              )}
            </div>
          </Card>
        );
      })}

      {preview && (
        <Card style={{ padding: 20, display: 'grid', gap: 12 }}>
          <h3 className="h3">{t('editor.preview')}</h3>
          <div style={{ overflowX: 'auto' }}>
            <div style={{ display: 'grid', gap: 4 }}>
              {preview.rows.map((r, i) => (
                <div
                  key={i}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${preview.columns}, 28px)`,
                    gap: 4,
                  }}
                >
                  {Array.from({ length: preview.columns }, (_, c) => {
                    const at = c - r.offset;
                    const cell = r.letters[at];
                    return (
                      <div
                        key={c}
                        style={{
                          height: 28,
                          display: 'grid',
                          placeItems: 'center',
                          fontWeight: 600,
                          borderRadius: 6,
                          border: cell ? '2px solid var(--text-muted)' : 'none',
                          color:
                            cell && c === preview.keyColumn
                              ? 'var(--on-primary)'
                              : undefined,
                          background:
                            cell && c === preview.keyColumn
                              ? 'var(--c-primary)'
                              : cell
                                ? 'var(--surface)'
                                : 'transparent',
                        }}
                      >
                        {cell ?? ''}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}
    </>
  );
}

const GRID_OPTIONS = Array.from(
  { length: GAME_LIMITS.picture.grid.max - GAME_LIMITS.picture.grid.min + 1 },
  (_, i) => {
    const n = GAME_LIMITS.picture.grid.min + i;
    return { value: String(n), label: String(n) };
  },
);

function PictureEditor({
  game,
  content,
  issues,
  onChange,
  onImage,
}: {
  game: GameDetail;
  content: PictureGameContent;
  issues: GameIssue[];
  onChange: (c: PictureGameContent) => void;
  onImage: (g: GameDetail) => void;
}) {
  const t = useT(gGames);
  const cm = useContractMessage();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [alternatives, setAlternatives] = useState(
    content.alternatives.join(', '),
  );
  useEffect(
    () => setAlternatives(content.alternatives.join(', ')),
    [content.alternatives],
  );

  // Đổi lưới thì giữ câu đã soạn theo thứ tự, thêm ô trống hoặc bỏ ô thừa.
  const setGrid = (rows: number, cols: number) =>
    onChange({
      ...content,
      rows,
      cols,
      tiles: Array.from(
        { length: rows * cols },
        (_, i) => content.tiles[i] ?? { question: '', answer: '' },
      ),
    });

  const upload = async (file: File | undefined) => {
    if (!file) return;
    const P = GAME_LIMITS.picture;
    if (!P.imageTypes.includes(file.type) || file.size > P.imageMaxBytes) {
      toast(tr(gGames, 'editor.imageInvalid'));
      return;
    }
    setUploading(true);
    try {
      onImage(await putGameImage(game.id, file));
    } catch (e) {
      toast(errorMessage(e, tr(gGames, 'editor.uploadFailed')));
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <>
      <Card
        style={{
          padding: 20,
          display: 'grid',
          gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        }}
      >
        <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
          <span className="label">{t('editor.imageLabel')}</span>
          {game.imageUrl ? (
            <div
              style={{
                position: 'relative',
                borderRadius: 12,
                overflow: 'hidden',
              }}
            >
              <img
                src={game.imageUrl}
                alt={t('editor.imageAlt')}
                style={{ width: '100%', display: 'block' }}
              />
              <div
                aria-hidden
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'grid',
                  gridTemplateColumns: `repeat(${content.cols}, 1fr)`,
                  gridTemplateRows: `repeat(${content.rows}, 1fr)`,
                }}
              >
                {content.tiles.map((_, i) => (
                  <div
                    key={i}
                    style={{
                      border: '1px dashed rgba(255,255,255,.8)',
                      display: 'grid',
                      placeItems: 'center',
                      color: '#fff',
                      fontWeight: 600,
                      textShadow: '0 1px 3px rgba(0,0,0,.7)',
                    }}
                  >
                    {i + 1}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="sm muted">{t('editor.noImage')}</p>
          )}
          {issueAt(issues, 'image') && (
            <p className="sm" style={{ color: 'var(--destructive)' }}>
              {cm(issueAt(issues, 'image'))}
            </p>
          )}
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png"
            hidden
            onChange={(e) => void upload(e.target.files?.[0])}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <Button
              variant="secondary"
              icon={ImagePlus}
              onClick={() => input.current?.click()}
              disabled={uploading}
            >
              {uploading
                ? t('editor.uploading')
                : game.imageUrl
                  ? t('editor.changeImage')
                  : t('editor.uploadImage')}
            </Button>
            {game.imageUrl && (
              <Button
                variant="ghost"
                onClick={() =>
                  void removeGameImage(game.id)
                    .then(onImage)
                    .catch((e) =>
                      toast(
                        errorMessage(e, tr(gGames, 'editor.removeImageFailed')),
                      ),
                    )
                }
              >
                {t('editor.removeImage')}
              </Button>
            )}
          </div>
        </div>
        <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
          <TextField
            label={t('editor.pictureKeyword')}
            value={content.keyword}
            maxLength={GAME_LIMITS.picture.keywordMaxLength}
            onChange={(e) => onChange({ ...content, keyword: e.target.value })}
            error={cm(issueAt(issues, 'keyword'))}
          />
          <TextField
            label={t('editor.alternatives')}
            value={alternatives}
            onChange={(e) => setAlternatives(e.target.value)}
            onBlur={() =>
              onChange({
                ...content,
                alternatives: alternatives
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
            hint={t('editor.alternativesHint', {
              max: GAME_LIMITS.picture.alternatives,
            })}
            error={cm(
              issueAt(issues, 'alternatives') ??
                issues.find((i) => i.path.startsWith('alternatives.'))?.message,
            )}
          />
          <div style={{ display: 'flex', gap: 12 }}>
            <SelectField
              label={t('editor.gridRows')}
              value={String(content.rows)}
              options={GRID_OPTIONS}
              onChange={(e) => setGrid(Number(e.target.value), content.cols)}
            />
            <SelectField
              label={t('editor.gridCols')}
              value={String(content.cols)}
              options={GRID_OPTIONS}
              onChange={(e) => setGrid(content.rows, Number(e.target.value))}
            />
          </div>
          {(issueAt(issues, 'grid') ?? issueAt(issues, 'tiles')) && (
            <p className="sm" style={{ color: 'var(--destructive)' }}>
              {cm(issueAt(issues, 'grid') ?? issueAt(issues, 'tiles'))}
            </p>
          )}
        </div>
      </Card>

      {content.tiles.map((tile, i) => (
        <Card key={i} style={{ padding: 16, display: 'grid', gap: 12 }}>
          <h3 className="h3">{t('editor.tile', { n: i + 1 })}</h3>
          <div
            style={{
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'minmax(240px, 2fr) minmax(160px, 1fr)',
            }}
          >
            <TextArea
              label={t('editor.question')}
              rows={2}
              value={tile.question}
              maxLength={GAME_LIMITS.questionMaxLength}
              onChange={(e) =>
                onChange({
                  ...content,
                  tiles: content.tiles.map((x, k) =>
                    k === i ? { ...x, question: e.target.value } : x,
                  ),
                })
              }
              error={cm(issueAt(issues, `tiles.${i}.question`))}
            />
            <TextField
              label={t('editor.answer')}
              value={tile.answer}
              maxLength={GAME_LIMITS.answerRawMaxLength}
              onChange={(e) =>
                onChange({
                  ...content,
                  tiles: content.tiles.map((x, k) =>
                    k === i ? { ...x, answer: e.target.value } : x,
                  ),
                })
              }
              error={cm(issueAt(issues, `tiles.${i}.answer`))}
            />
          </div>
        </Card>
      ))}
    </>
  );
}
