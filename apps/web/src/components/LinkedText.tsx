import { Fragment } from 'react';

/** Địa chỉ web trong chữ thuần: bắt đầu bằng http(s):// hoặc www. */
const LINK = /(?:https?:\/\/|www\.)[^\s<>"“”]+/gi;

/** Bỏ dấu câu dính cuối địa chỉ; dấu ")" chỉ giữ khi địa chỉ có "(" đi kèm. */
function trimLink(raw: string) {
  let url = raw;
  for (;;) {
    const last = url.slice(-1);
    const extra =
      '.,;:!?\'’"…]}'.includes(last) ||
      (last === ')' && url.split(')').length > url.split('(').length);
    if (!last || !extra) return url;
    url = url.slice(0, -1);
  }
}

/** Chữ người dùng viết, địa chỉ web thành liên kết mở ở tab mới (RB-147). Không nhận HTML hay Markdown. */
export function LinkedText({ text }: { text: string }) {
  const parts: { text: string; href?: string }[] = [];
  let at = 0;
  for (const hit of text.matchAll(LINK)) {
    const url = trimLink(hit[0]);
    const href = /^www\./i.test(url) ? `https://${url}` : url;
    if (!URL.canParse(href)) continue;
    parts.push({ text: text.slice(at, hit.index) }, { text: url, href });
    at = hit.index + url.length;
  }
  parts.push({ text: text.slice(at) });
  return (
    <>
      {parts.map((p, i) =>
        p.href ? (
          <a
            key={i}
            href={p.href}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
          >
            {p.text}
          </a>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}
