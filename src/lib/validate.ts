/**
 * Build-time validation for the content JSON. Deliberately hand-rolled and
 * dependency-free: it runs only at build (and in the admin before save),
 * and a failure message must name the collection, the item and the field
 * in plain language.
 */
import type {
  Certificate,
  EducationItem,
  ExperienceItem,
  Profile,
  Project,
  SkillGroup,
  Testimonial,
} from './types';

export class ContentError extends Error {}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/* media-wire builds the embed URL from the bare ID, so a pasted watch URL
   or share link would be percent-encoded into the embed path and the
   player would never load. Reject anything that is not a bare ID here,
   where the admin can show the mistake before save. */
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d+$/;

function fail(where: string, msg: string): never {
  throw new ContentError(`${where}: ${msg}`);
}

/* A bare prefix check let "https://" (no host), "https:///path" (the
   path parsed as the host), userinfo ("https://user@host") and control
   characters through to rendered hrefs / JSON-LD sameAs. Parse for real
   and require a plain host with no credentials. */
function validHttpsUrl(raw: string): boolean {
  if (/[\u0000-\u001f\u007f\s]/.test(raw)) return false;
  if (!/^https:\/\/[^\/?#]+/i.test(raw)) return false;
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      Boolean(parsed.hostname) &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(o: Record<string, unknown>, key: string, where: string, required = true): string {
  const v = o[key];
  if (v === undefined || v === null || v === '') {
    if (required) fail(where, `"${key}" is required`);
    return '';
  }
  if (typeof v !== 'string') fail(where, `"${key}" must be text`);
  // A whitespace-only value passes every truthiness guard downstream and
  // renders as an empty element (blank meta line, empty pill). Required
  // fields reject it like an empty string; optional fields normalize to
  // absent so the guards downstream actually hide the element.
  if (!v.trim()) {
    if (required) fail(where, `"${key}" must not be blank`);
    o[key] = '';
    return '';
  }
  return v;
}

/* Single media references (cover, poster, certificate image, profile
   photo/resume) go through withBase() exactly as stored, so a padded
   value (" /media/x.webp ") emits a broken URL — the same failure the
   gallery/freeTimePhotos list guards and the model-src guard already
   reject. These five fields only had str(), which accepts padding. */
function mediaRef(
  o: Record<string, unknown>,
  key: string,
  where: string,
  required = true,
): string {
  const v = str(o, key, where, required);
  if (v && v !== v.trim())
    fail(where, `"${key}" must not have leading or trailing spaces (got "${v}")`);
  return v;
}

function bool(o: Record<string, unknown>, key: string, where: string): boolean {
  const v = o[key];
  if (typeof v !== 'boolean') fail(where, `"${key}" must be true or false`);
  return v;
}

/* `sample` is the seed-content honesty gate: content.ts keeps sample
   items off the public site by comparing `sample !== true` (and
   `!g.sample` for skill groups). A non-boolean value — a hand-edited
   "true" string — slips past the strict comparison and publishes seed
   content as if it were Taha's own, so every collection that carries
   the flag validates its type when present. */
function sampleFlag(o: Record<string, unknown>, where: string): void {
  if (o['sample'] !== undefined) bool(o, 'sample', where);
}

function num(o: Record<string, unknown>, key: string, where: string, required = true): number {
  const v = o[key];
  if (v === undefined || v === null) {
    if (required) fail(where, `"${key}" is required`);
    return 0;
  }
  if (typeof v !== 'number' || Number.isNaN(v)) fail(where, `"${key}" must be a number`);
  return v;
}

function strArr(o: Record<string, unknown>, key: string, where: string): string[] {
  const v = o[key];
  if (v === undefined) fail(where, `"${key}" is missing (use [] when empty)`);
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string'))
    fail(where, `"${key}" must be a list of text values`);
  if ((v as string[]).some((x) => !x.trim()))
    fail(where, `"${key}" entries must not be blank`);
  // A padded entry (" CAD ") is a different string from its trimmed twin,
  // so it slips past the duplicate check below and renders as a second,
  // visually identical pill/chip whose filter value matches only its own
  // card; padded gallery paths likewise emit broken URLs. Social links
  // already reject spaces for the same reason — lists get the same guard.
  if ((v as string[]).some((x) => x !== x.trim()))
    fail(where, `"${key}" entries must not have leading or trailing spaces`);
  // A repeated entry renders twice (duplicate gallery figure, doubled
  // pill) and collides as a React key in ProjectArticle/Preview, where
  // list items are keyed by their own text. Categories already rejected
  // duplicates; every text list gets the same guard.
  const seen = new Set<string>();
  for (const x of v as string[]) {
    if (seen.has(x)) fail(where, `"${key}" contains "${x}" twice — entries must be unique`);
    seen.add(x);
  }
  return v as string[];
}

/* Object lists in ProjectArticle are keyed by one identifying field
   (model src, video provider+id, link url, metric label), so a repeat
   of that field is the same duplicate-render/key collision as above. */
function uniqueKeys(
  items: Record<string, unknown>[],
  keyOf: (item: Record<string, unknown>) => string,
  key: string,
  where: string,
): void {
  const seen = new Set<string>();
  for (const item of items) {
    const k = keyOf(item);
    if (seen.has(k)) fail(where, `"${key}" contains "${k}" twice — entries must be unique`);
    seen.add(k);
  }
}

function date(o: Record<string, unknown>, key: string, where: string, required = true): void {
  const v = o[key];
  if (v === undefined || v === null || v === '') {
    if (required) fail(where, `"${key}" is required`);
    return;
  }
  // Whitespace-only optional date (hand-edited JSON / restored draft)
  // is absent, mirroring str(): rejecting it failed the build over a
  // field the admin picker shows blank, and dateOrder() compared the
  // spaces against the start date. Normalize before those checks run.
  if (typeof v === 'string' && !v.trim()) {
    if (required) fail(where, `"${key}" must not be blank`);
    o[key] = '';
    return;
  }
  if (typeof v !== 'string' || !ISO_DATE.test(v))
    fail(where, `"${key}" must be a date like 2026-03-14 (got ${JSON.stringify(v)})`);
  // Shape alone is not a date: 2026-02-30 rolls over to March when
  // rendered and 2026-13-40 renders as raw ISO text, so require a real
  // calendar day (UTC round-trip must reproduce the components).
  const [y = 0, m = 0, d = 0] = v.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d)
    fail(where, `"${key}" is not a real calendar date (got "${v}")`);
}

/* Filter vocabularies ride in separator-joined encodings: card
   data-tags/data-skills join on "|" and the projects ?tags= param joins
   on ",". An entry containing its separator silently splits into two
   phantom values, so its chip can never match its own card. */
function filterTokens(values: string[], key: string, where: string, separators: string): void {
  for (const v of values) {
    if ([...separators].some((s) => v.includes(s)))
      fail(where, `"${key}" entry "${v}" must not contain ${[...separators].map((s) => `"${s}"`).join(' or ')}`);
  }
}

function dateOrder(o: Record<string, unknown>, where: string): void {
  const s = o['startDate'];
  const e = o['endDate'];
  if (typeof s === 'string' && typeof e === 'string' && e !== '' && e < s)
    fail(where, `end date (${e}) is before start date (${s})`);
}

function slug(o: Record<string, unknown>, where: string): string {
  const id = str(o, 'id', where);
  if (!SLUG.test(id))
    fail(where, `"id" must be lowercase letters, numbers and hyphens (got "${id}")`);
  return id;
}

function uniqueIds(items: { id: string }[], where: string): void {
  const seen = new Set<string>();
  for (const it of items) {
    if (seen.has(it.id)) fail(where, `two items share the id "${it.id}" — ids must be unique`);
    seen.add(it.id);
  }
}

function asArray(data: unknown, where: string): Record<string, unknown>[] {
  if (!Array.isArray(data)) fail(where, 'file must contain a list of items');
  return data.map((d, i) => {
    if (!isObj(d)) fail(where, `item ${i + 1} is not an object`);
    return d;
  });
}

/* ------------------------------------------------------------ collections */

export function validateProjects(data: unknown): Project[] {
  const items = asArray(data, 'projects.json');
  for (const o of items) {
    const where = `projects.json › "${o['title'] ?? o['id'] ?? '?'}"`;
    slug(o, where);
    str(o, 'title', where);
    str(o, 'tagline', where);
    str(o, 'summary', where);
    str(o, 'body', where);
    str(o, 'role', where);
    const teamSize = o['teamSize'];
    if (
      teamSize !== undefined &&
      teamSize !== null &&
      (typeof teamSize !== 'number' || !Number.isFinite(teamSize) || teamSize <= 0)
    ) {
      fail(where, '"teamSize" must be a finite positive number');
    }
    date(o, 'startDate', where);
    date(o, 'endDate', where, false);
    dateOrder(o, where);
    const status = str(o, 'status', where);
    if (!['completed', 'in-progress', 'planned', 'archived'].includes(status))
      fail(where, `"status" must be completed, in-progress, planned or archived`);
    str(o, 'category', where);
    filterTokens(strArr(o, 'tags', where), 'tags', where, ',|');
    strArr(o, 'stack', where);
    mediaRef(o, 'cover', where);
    strArr(o, 'gallery', where);
    strArr(o, 'highlights', where);
    bool(o, 'featured', where);
    bool(o, 'confidential', where);
    bool(o, 'published', where);
    sampleFlag(o, where);
    num(o, 'order', where);
    for (const k of ['models', 'videos', 'links', 'metrics'] as const) {
      if (!Array.isArray(o[k])) fail(where, `"${k}" must be a list (use [] when empty)`);
      // A null (or text/number) entry reaches str() below unchecked:
      // null throws a raw TypeError instead of the plain-language
      // ContentError this file promises, and a text entry reports a
      // misleading "label is required". Name the list and entry here,
      // like asArray does for top-level items.
      (o[k] as unknown[]).forEach((entry, i) => {
        if (!isObj(entry)) fail(where, `"${k}" entry ${i + 1} is not an object`);
      });
    }
    for (const m of o['models'] as Record<string, unknown>[]) {
      const src = str(m, 'src', `${where} › model`);
      // The viewer fetches the GLB, and the public CSP allows
      // connect-src 'self' only — an external http(s)://, scheme-relative
      // or data: model can never load, it just strands visitors on the
      // load-error retry. Images may be external (img-src https:), models
      // may not: require the site-local path the media picker produces.
      // Padding breaks withBase the same way padded list entries did.
      if (src !== src.trim() || /^[a-z][a-z\d+.-]*:/i.test(src) || src.startsWith('//'))
        fail(
          `${where} › model`,
          `"src" must be a site-local path like /media/models/arm.glb, not a URL (got "${src}")`,
        );
      str(m, 'label', `${where} › model`);
      // Poster was the one optional field never validated: a whitespace
      // value is truthy, so it rendered a broken poster <img> and a
      // broken model-viewer poster instead of no poster at all.
      mediaRef(m, 'poster', `${where} › model`, false);
    }
    for (const v of o['videos'] as Record<string, unknown>[]) {
      const p = str(v, 'provider', `${where} › video`);
      if (p !== 'youtube' && p !== 'vimeo') fail(where, 'video provider must be youtube or vimeo');
      const vid = str(v, 'id', `${where} › video`);
      if (p === 'youtube' && !YOUTUBE_ID.test(vid))
        fail(
          `${where} › video`,
          `"id" must be the 11-character YouTube video ID, not a URL (got "${vid}")`,
        );
      if (p === 'vimeo' && !VIMEO_ID.test(vid))
        fail(`${where} › video`, `"id" must be the numeric Vimeo video ID, not a URL (got "${vid}")`);
      str(v, 'label', `${where} › video`);
    }
    for (const l of o['links'] as Record<string, unknown>[]) {
      str(l, 'label', `${where} › link`);
      const url = str(l, 'url', `${where} › link`);
      if (!validHttpsUrl(url)) fail(where, `link "${url}" must be a valid https:// URL`);
      const kind = str(l, 'kind', `${where} › link`);
      if (!['repo', 'demo', 'paper', 'other'].includes(kind))
        fail(where, 'link kind must be repo, demo, paper or other');
    }
    for (const m of o['metrics'] as Record<string, unknown>[]) {
      str(m, 'label', `${where} › metric`);
      str(m, 'value', `${where} › metric`);
    }
    uniqueKeys(o['models'] as Record<string, unknown>[], (m) => String(m['src']), 'models', where);
    uniqueKeys(
      o['videos'] as Record<string, unknown>[],
      (v) => `${String(v['provider'])}-${String(v['id'])}`,
      'videos',
      where,
    );
    uniqueKeys(o['links'] as Record<string, unknown>[], (l) => String(l['url']), 'links', where);
    uniqueKeys(
      o['metrics'] as Record<string, unknown>[],
      (m) => String(m['label']),
      'metrics',
      where,
    );
  }
  uniqueIds(items as unknown as { id: string }[], 'projects.json');
  return items as unknown as Project[];
}

export function validateCertificates(data: unknown): Certificate[] {
  const items = asArray(data, 'certificates.json');
  for (const o of items) {
    const where = `certificates.json › "${o['title'] ?? o['id'] ?? '?'}"`;
    slug(o, where);
    str(o, 'title', where);
    str(o, 'issuer', where);
    date(o, 'issueDate', where);
    date(o, 'expiryDate', where, false);
    const issueDate = o['issueDate'];
    const expiryDate = o['expiryDate'];
    if (
      typeof issueDate === 'string' &&
      typeof expiryDate === 'string' &&
      expiryDate !== '' &&
      expiryDate < issueDate
    ) {
      fail(where, `expiry date (${expiryDate}) is before issue date (${issueDate})`);
    }
    str(o, 'credentialId', where, false);
    mediaRef(o, 'image', where);
    filterTokens(strArr(o, 'skills', where), 'skills', where, '|');
    bool(o, 'featured', where);
    bool(o, 'published', where);
    sampleFlag(o, where);
  }
  uniqueIds(items as unknown as { id: string }[], 'certificates.json');
  return items as unknown as Certificate[];
}

export function validateExperience(data: unknown): ExperienceItem[] {
  const items = asArray(data, 'experience.json');
  for (const o of items) {
    const where = `experience.json › "${o['role'] ?? o['id'] ?? '?'}"`;
    slug(o, where);
    str(o, 'role', where);
    str(o, 'organisation', where);
    str(o, 'location', where, false);
    date(o, 'startDate', where);
    date(o, 'endDate', where, false);
    dateOrder(o, where);
    str(o, 'description', where);
    strArr(o, 'highlights', where);
    bool(o, 'published', where);
    sampleFlag(o, where);
  }
  uniqueIds(items as unknown as { id: string }[], 'experience.json');
  return items as unknown as ExperienceItem[];
}

export function validateEducation(data: unknown): EducationItem[] {
  const items = asArray(data, 'education.json');
  for (const o of items) {
    const where = `education.json › "${o['qualification'] ?? o['id'] ?? '?'}"`;
    slug(o, where);
    str(o, 'qualification', where);
    str(o, 'institution', where);
    str(o, 'location', where, false);
    date(o, 'startDate', where);
    date(o, 'endDate', where, false);
    dateOrder(o, where);
    str(o, 'description', where, false);
    strArr(o, 'coursework', where);
    bool(o, 'published', where);
    sampleFlag(o, where);
  }
  uniqueIds(items as unknown as { id: string }[], 'education.json');
  return items as unknown as EducationItem[];
}

export function validateSkills(data: unknown): SkillGroup[] {
  const items = asArray(data, 'skills.json');
  for (const o of items) {
    const where = `skills.json › "${o['label'] ?? o['id'] ?? '?'}"`;
    slug(o, where);
    str(o, 'label', where);
    strArr(o, 'skills', where);
    num(o, 'order', where);
    sampleFlag(o, where);
  }
  uniqueIds(items as unknown as { id: string }[], 'skills.json');
  return items as unknown as SkillGroup[];
}

export function validateTestimonials(data: unknown): Testimonial[] {
  const items = asArray(data, 'testimonials.json');
  for (const o of items) {
    const where = `testimonials.json › "${o['author'] ?? o['id'] ?? '?'}"`;
    slug(o, where);
    str(o, 'quote', where);
    str(o, 'author', where);
    str(o, 'title', where);
    str(o, 'organisation', where, false);
    const link = str(o, 'link', where, false);
    if (link && !validHttpsUrl(link))
      fail(where, `link "${link}" must be a valid https:// URL`);
    bool(o, 'published', where);
    sampleFlag(o, where);
  }
  uniqueIds(items as unknown as { id: string }[], 'testimonials.json');
  return items as unknown as Testimonial[];
}

export function validateProfile(data: unknown): Profile {
  if (!isObj(data)) fail('profile.json', 'file must contain a profile object');
  const where = 'profile.json';
  str(data, 'name', where);
  str(data, 'headline', where);
  str(data, 'location', where);
  str(data, 'availability', where);
  str(data, 'shortBio', where);
  str(data, 'longBio', where);
  mediaRef(data, 'photo', where, false);
  mediaRef(data, 'resumeFile', where, false);
  const formspreeEndpoint = str(data, 'formspreeEndpoint', where, false);
  if (formspreeEndpoint && !/^https:\/\/formspree\.io\//.test(formspreeEndpoint))
    fail(where, 'formspreeEndpoint must start with https://formspree.io/');
  if (formspreeEndpoint && /\s/.test(formspreeEndpoint))
    fail(where, 'formspreeEndpoint must not contain spaces');
  const freeTimePhotos = data['freeTimePhotos'];
  if (
    freeTimePhotos !== undefined &&
    (!Array.isArray(freeTimePhotos) || freeTimePhotos.some((p) => typeof p !== 'string'))
  ) {
    fail(where, '"freeTimePhotos" must be a list of text values');
  }
  if (Array.isArray(freeTimePhotos) && freeTimePhotos.some((p) => !(p as string).trim()))
    fail(where, '"freeTimePhotos" entries must not be blank');
  if (
    Array.isArray(freeTimePhotos) &&
    freeTimePhotos.some((p) => (p as string) !== (p as string).trim())
  )
    fail(where, '"freeTimePhotos" entries must not have leading or trailing spaces');
  if (
    Array.isArray(freeTimePhotos) &&
    new Set(freeTimePhotos as string[]).size !== freeTimePhotos.length
  )
    fail(where, '"freeTimePhotos" must not contain duplicate entries');
  const email = str(data, 'email', where);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(where, `"${email}" is not a valid email`);
  const socials = data['socials'];
  if (!isObj(socials)) fail(where, '"socials" must be an object');
  const seenSocials = new Set<string>();
  for (const [key, link] of Object.entries(socials)) {
    if (link === undefined || link === '') continue;
    if (typeof link !== 'string') fail(where, `"socials.${key}" must be text`);
    if (!validHttpsUrl(link))
      fail(where, `"socials.${key}" must be a valid https:// URL`);
    // The same URL under two keys would duplicate rel="me" links and
    // JSON-LD sameAs. Reject like duplicate freeTimePhotos/strArr
    // entries instead of publishing either.
    if (seenSocials.has(link)) fail(where, `"socials.${key}" duplicates another social link`);
    seenSocials.add(link);
  }
  strArr(data, 'categories', where);
  return data as unknown as Profile;
}
