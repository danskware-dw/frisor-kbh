import { MetadataRoute } from 'next';
import { siteConfig } from '@/data/site';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteConfig.url;
  return [
    {
      url: base,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${base}/booking`,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${base}/privatlivspolitik`,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];
}
