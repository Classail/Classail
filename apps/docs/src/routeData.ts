// Chia site thành các mục lớn: mỗi nhóm cấp 1 trong `sidebar` của astro.config.mjs
// là một mục, hiện ở thanh mục trên cùng (src/components/Header.astro). Trang đang
// đọc chỉ thấy sidebar của mục chứa nó, và nút Trang trước / Trang sau không
// nhảy sang mục khác.
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import type { StarlightRouteData } from '@astrojs/starlight/route-data';

type Entry = StarlightRouteData['sidebar'][number];
type Link = Extract<Entry, { type: 'link' }>;

export interface DocSection {
  label: string;
  href: string;
  current: boolean;
}

const flatten = (entries: Entry[]): Link[] =>
  entries.flatMap((e) => (e.type === 'link' ? [e] : flatten(e.entries)));

export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  const groups = route.sidebar.filter(
    (e): e is Extract<Entry, { type: 'group' }> => e.type === 'group',
  );

  const sections: DocSection[] = groups.map((g) => {
    const links = flatten(g.entries);
    return {
      label: g.label,
      href: links[0]?.href ?? '#',
      current: links.some((l) => l.isCurrent),
    };
  });
  (context.locals as { aqSections?: DocSection[] }).aqSections = sections;

  const index = sections.findIndex((s) => s.current);
  if (index === -1) return; // landing hoặc trang không nằm trong mục nào

  const section = groups[index];
  route.sidebar = section.entries;

  const links = flatten(section.entries);
  const at = links.findIndex((l) => l.isCurrent);
  route.pagination = {
    prev: at > 0 ? links[at - 1] : undefined,
    next: at < links.length - 1 ? links[at + 1] : undefined,
  };
});
