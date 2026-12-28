import type { MetadataRoute } from 'next';
import { PUBLIC_PAGES, siteUrl } from '@/lib/siteMetadata';

export default function sitemap(): MetadataRoute.Sitemap {
  const site = siteUrl();
  return PUBLIC_PAGES.map((path) => ({ url: `${site}${path}` }));
}
