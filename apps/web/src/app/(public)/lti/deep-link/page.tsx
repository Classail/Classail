'use client';

// Chọn nội dung (Deep Linking, F95). Giảng viên chọn nội dung khi thêm hoạt động Aquora trên LMS; LMS mở trang này trong
// hộp thoại (iframe) sau bước /lti/launch. Giảng viên chọn một bài đang mở của mình; API ký LtiDeepLinkingResponse,
// trang tự gửi form POST `JWT` về LMS để điền sẵn hoạt động.
import { useEffect, useRef, useState } from 'react';
import type {
  AssignmentSummary,
  LtiDeepLinkInfo,
  LtiDeepLinkResponse,
  Paginated,
} from '@aquora/contracts';
import { api, errorMessage } from '@aquora/web-core/api';
import { useT } from '@aquora/web-core/i18n';
import { Button } from '@aquora/ui';
import { gLti } from '@/lib/i18n/messages/g-lti';

/** Gửi JWT về LMS bằng form POST trong cùng khung (Deep Linking 2.0 mục 4.5: trường tên `JWT`). */
function postToLms({ returnUrl, jwt }: LtiDeepLinkResponse) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = returnUrl;
  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = 'JWT';
  input.value = jwt;
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
}

export default function LtiDeepLinkPage() {
  const t = useT(gLti);
  const [id, setId] = useState<string | null>(null);
  const [info, setInfo] = useState<LtiDeepLinkInfo | null>(null);
  const [items, setItems] = useState<AssignmentSummary[] | null>(null);
  const [selected, setSelected] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const c = new URLSearchParams(window.location.search).get('c');
    if (!c) {
      setError(t('deepLink.missing'));
      return;
    }
    setId(c);
    (async () => {
      try {
        const [i, list] = await Promise.all([
          api<LtiDeepLinkInfo>(`/lti/deep-links/${encodeURIComponent(c)}`),
          api<Paginated<AssignmentSummary>>('/assignments', {
            query: { status: 'OPEN', pageSize: 100 },
          }),
        ]);
        setInfo(i);
        setItems(list.data);
        if (list.data.length === 1) setSelected(list.data[0].id);
      } catch (e) {
        setError(errorMessage(e));
      }
    })();
  }, [t]);

  async function submit() {
    if (!id || !selected || sending) return;
    setSending(true);
    setError('');
    try {
      postToLms(
        await api<LtiDeepLinkResponse>(
          `/lti/deep-links/${encodeURIComponent(id)}/response`,
          { method: 'POST', body: { assignmentId: selected } },
        ),
      );
    } catch (e) {
      setError(errorMessage(e));
      setSending(false);
    }
  }

  const platform = info?.platformName ?? 'LMS';

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold">{t('deepLink.title')}</h1>
        {info?.contextTitle && (
          <p className="text-muted-foreground text-sm">
            {t('deepLink.course', {
              platform: info.platformName,
              course: info.contextTitle,
            })}
          </p>
        )}
      </header>

      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!error && items === null && id && (
        <p className="text-muted-foreground">{t('deepLink.loading')}</p>
      )}

      {items && items.length === 0 && (
        <div className="flex flex-col items-start gap-3">
          <p>{t('deepLink.empty')}</p>
          <a
            className="text-primary underline"
            href="/quizzes"
            target="_blank"
            rel="noreferrer"
          >
            {t('deepLink.openAquora')}
          </a>
        </div>
      )}

      {items && items.length > 0 && (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">{t('deepLink.title')}</legend>
            {items.map((a) => (
              <label
                key={a.id}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${
                  selected === a.id ? 'border-primary bg-primary/5' : ''
                }`}
              >
                <input
                  type="radio"
                  name="assignment"
                  value={a.id}
                  checked={selected === a.id}
                  onChange={() => setSelected(a.id)}
                  className="mt-1"
                />
                <span className="flex flex-col">
                  <span className="font-medium">{a.title}</span>
                  <span className="text-muted-foreground text-sm">
                    {a.className ?? t('deepLink.noClass')} ·{' '}
                    {t('deepLink.submitted', {
                      done: a.submittedCount,
                      total: a.recipientCount,
                    })}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="text-muted-foreground text-sm">
            {t('deepLink.hint', { platform })}
          </p>
          <div>
            <Button onClick={submit} disabled={!selected || sending}>
              {sending
                ? t('deepLink.sending', { platform })
                : t('deepLink.pick', { platform })}
            </Button>
          </div>
        </>
      )}
    </main>
  );
}
