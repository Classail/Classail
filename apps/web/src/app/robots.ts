import type { MetadataRoute } from 'next';
import { robotsFor, siteUrl } from '@/lib/siteMetadata';

export default function robots(): MetadataRoute.Robots {
  return robotsFor(process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT, siteUrl());
}
