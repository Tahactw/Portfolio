/**
 * Build-time responsive variants for public/media images.
 *
 * The admin panel uploads originals to public/media/ via the GitHub API,
 * so variants cannot be pre-committed per upload and Astro's image
 * pipeline (src/assets only) cannot see them. This integration generates
 * WebP variants (see src/lib/image-variants.mjs for the naming contract)
 * straight into dist/ after the build, and serves the same variants
 * on the fly in `astro dev` so srcset never 404s locally either.
 *
 * Originals are never modified, enlarged, or required to change: the
 * admin media flow is untouched.
 */
import { existsSync, statSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { VARIANT_WIDTHS } from '../src/lib/image-variants.mjs';

const SOURCE_RE = /\.(?:webp|jpe?g|png)$/i;
const VARIANT_RE = new RegExp(`^(.+)-(?:${VARIANT_WIDTHS.join('|')})w\\.webp$`);
// Priority order shared by build and dev: when two originals share a stem
// (foo.jpg + foo.png, e.g. committed by hand), both map to the same
// foo-<width>w.webp variant names, so exactly one must win — the same
// one in dev and in the deployed build.
const SOURCE_EXTS = ['.webp', '.jpg', '.jpeg', '.png'];
// SOURCE_RE is case-insensitive, so a committed photo.JPG builds variants
// in production; dev must resolve the uppercase original too, not 404.
const DEV_SOURCE_EXTS = SOURCE_EXTS.flatMap((ext) => [ext, ext.toUpperCase()]);

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield full;
  }
}

async function renderVariant(sourceAbs, width) {
  // Buffer input, not the path: sharp/libvips caches path inputs by
  // filename, so an original overwritten in place during `astro dev`
  // would keep rendering the old image even after the cache below
  // notices the change (verified: same path, new bytes, stale output).
  return sharp(await readFile(sourceAbs))
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
}

export default function responsiveImages() {
  let base = '/';
  let mediaDir = '';

  return {
    name: 'responsive-images',
    hooks: {
      'astro:config:done': ({ config }) => {
        base = config.base;
        mediaDir = path.join(fileURLToPath(config.publicDir), 'media');
      },

      'astro:build:done': async ({ dir, logger }) => {
        if (!existsSync(mediaDir)) return;
        const outRoot = path.join(fileURLToPath(dir), 'media');
        let count = 0;
        let bytes = 0;
        const sources = [];
        for await (const file of walk(mediaDir)) {
          if (SOURCE_RE.test(file)) sources.push(file);
        }
        // Same-stem originals collide on every variant name; process in
        // SOURCE_EXTS priority order (as dev does) and skip the rest
        // instead of letting readdir order silently overwrite variants.
        const priority = (file) =>
          SOURCE_EXTS.indexOf(path.extname(file).toLowerCase());
        sources.sort((a, b) => priority(a) - priority(b));
        const seenStems = new Set();
        for (const file of sources) {
          const rel = path.relative(mediaDir, file);
          const stem = rel.replace(SOURCE_RE, '');
          if (seenStems.has(stem)) {
            logger.warn(
              `responsive-images: skipping ${rel} — another original already provides the ${stem}-<width>w.webp variants`,
            );
            continue;
          }
          seenStems.add(stem);
          for (const width of VARIANT_WIDTHS) {
            const out = path.join(outRoot, rel.replace(SOURCE_RE, `-${width}w.webp`));
            const buf = await renderVariant(file, width);
            await mkdir(path.dirname(out), { recursive: true });
            await writeFile(out, buf);
            count += 1;
            bytes += buf.length;
          }
        }
        logger.info(
          `generated ${count} responsive image variants (${(bytes / 1024).toFixed(0)} KB)`,
        );
      },

      'astro:server:setup': ({ server }) => {
        const cache = new Map();
        const prefix = `${base.replace(/\/+$/, '')}/media/`;
        server.middlewares.use(async (req, res, next) => {
          try {
            const url = decodeURIComponent((req.url ?? '').split('?')[0]);
            if (!url.startsWith(prefix)) return next();
            const rel = url.slice(prefix.length);
            const match = rel.match(VARIANT_RE);
            if (!match) return next();
            const width = Number(rel.match(/-(\d+)w\.webp$/)[1]);

            let sourceAbs = null;
            for (const ext of DEV_SOURCE_EXTS) {
              const candidate = path.join(mediaDir, match[1] + ext);
              if (!candidate.startsWith(mediaDir + path.sep)) return next();
              if (existsSync(candidate)) {
                sourceAbs = candidate;
                break;
              }
            }
            // No original: a committed file that merely looks like a
            // variant is served statically as-is.
            if (!sourceAbs) return next();

            // Key alone is not enough: overwriting the original in place
            // (re-upload, re-export) must not serve the stale variant for
            // the rest of the dev-server session.
            const { mtimeMs, size } = statSync(sourceAbs);
            const key = `${sourceAbs}:${width}`;
            const hit = cache.get(key);
            if (!hit || hit.mtimeMs !== mtimeMs || hit.size !== size) {
              cache.set(key, {
                mtimeMs,
                size,
                buf: await renderVariant(sourceAbs, width),
              });
            }
            res.setHeader('Content-Type', 'image/webp');
            res.setHeader('Cache-Control', 'no-cache');
            res.end(cache.get(key).buf);
          } catch {
            next();
          }
        });
      },
    },
  };
}
