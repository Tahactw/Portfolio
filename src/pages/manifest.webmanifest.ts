import type { APIRoute } from 'astro';
import { profile } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /manifest.webmanifest — installable-app metadata, generated at build
 * time from the same validated profile the pages use, so the app name and
 * description can never drift from the site. Colours are the night-theme
 * tokens from src/styles/tokens.css (--c-ink), the default theme.
 *
 * Single new file; no shared files touched. The <link rel="manifest">
 * tag in BaseLayout.astro is a deliberate follow-up once the OG-graft
 * PR (#26) merges, so this slice cannot collide with it.
 */
export const GET: APIRoute = () => {
  const manifest = {
    name: `${profile.name} — ${profile.headline}`,
    short_name: profile.name,
    description: profile.shortBio,
    lang: 'en',
    start_url: withBase('/'),
    scope: withBase('/'),
    display: 'standalone',
    background_color: '#0b1e28',
    theme_color: '#0b1e28',
    icons: [
      {
        src: withBase('/favicon.svg'),
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };
  return new Response(JSON.stringify(manifest, null, 2), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8' },
  });
};
