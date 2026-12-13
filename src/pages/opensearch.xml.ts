import type { APIRoute } from 'astro';
import { profile } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /opensearch.xml — an OpenSearch description document, so browsers can
 * offer this site as a search engine. The template points at the
 * projects page's existing ?q= filter, so a browser search lands on
 * real, shareable results. Generated at build time from the same
 * validated profile the rest of the site uses, so the name and
 * description can never drift from what the site publishes.
 * Single new file; the autodiscovery <link rel="search"> tag in
 * BaseLayout is a follow-up once the OG graft (#26) merges, to avoid
 * colliding with it.
 */
const escapeXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">',
    `  <ShortName>${escapeXml(profile.name)}</ShortName>`,
    `  <Description>${escapeXml(`${profile.headline}. Search projects by ${profile.name}.`)}</Description>`,
    `  <Url type="text/html" template="${escapeXml(url('/projects'))}?q={searchTerms}"/>`,
    `  <Image width="16" height="16" type="image/svg+xml">${escapeXml(url('/favicon.svg'))}</Image>`,
    '  <InputEncoding>UTF-8</InputEncoding>',
    '  <Language>en</Language>',
    '</OpenSearchDescription>',
    '',
  ].join('\n');

  return new Response(xml, {
    headers: { 'Content-Type': 'application/opensearchdescription+xml; charset=utf-8' },
  });
};
