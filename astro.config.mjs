// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwind from '@astrojs/tailwind';
import responsiveImages from './integrations/responsive-images.mjs';

/**
 * Site + base path are derived automatically so the owner never edits this file.
 *
 * In GitHub Actions, GITHUB_REPOSITORY is "owner/repo":
 *   - repo named  owner.github.io  -> site https://owner.github.io,      base /
 *   - any other repo name          -> site https://owner.github.io,      base /repo/
 *
 * Locally (npm run dev / build on your machine) it falls back to base "/".
 * If you later attach a custom domain, set the CUSTOM_DOMAIN env var in the
 * workflow (see .github/workflows/deploy.yml) — nothing here needs editing.
 */
const ghRepo = process.env.GITHUB_REPOSITORY; // e.g. "Tahactw/Portfolio"
const customDomain = process.env.CUSTOM_DOMAIN; // e.g. "tahamohammed.com"

let site = 'http://localhost:4321';
let base = '/';

if (customDomain) {
  site = `https://${customDomain}`;
  base = '/';
} else if (ghRepo && ghRepo.includes('/')) {
  const owner = ghRepo.split('/')[0] ?? '';
  const repo = ghRepo.split('/')[1] ?? '';
  site = `https://${owner.toLowerCase()}.github.io`;
  base = repo.toLowerCase() === `${owner.toLowerCase()}.github.io` ? '/' : `/${repo}/`;
}

export default defineConfig({
  site,
  base,
  trailingSlash: 'ignore',
  output: 'static',
  integrations: [
    react(),
    tailwind({ applyBaseStyles: false }),
    sitemap({
      // Exclude only the admin route itself (first segment after the
      // base). A substring test would also drop public pages whose slug
      // merely contains "admin" — e.g. a published project at
      // /projects/admin-dashboard/ would silently vanish from the
      // sitemap while staying live and indexable.
      filter: (page) => {
        const { pathname } = new URL(page);
        const route = (pathname.startsWith(base) ? pathname.slice(base.length) : pathname)
          .split('/')
          .filter(Boolean);
        return route[0] !== 'admin';
      },
    }),
    // srcset variants for public/media images, generated into dist at
    // build time so admin uploads need no pre-generated files.
    responsiveImages(),
  ],
  build: {
    inlineStylesheets: 'auto',
  },
  vite: {
    build: {
      assetsInlineLimit: 2048,
    },
  },
});
