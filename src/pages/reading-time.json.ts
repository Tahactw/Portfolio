import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';

/**
 * /reading-time.json — word count and estimated reading time for every
 * published, non-sample, non-confidential project case study, in site
 * order, so list and card UIs can show an honest "x min read" without
 * shipping each Markdown body to the client. Counts cover the summary
 * plus the body, with Markdown syntax stripped before counting; the
 * estimate assumes 200 words per minute and never rounds below one.
 * Generated at build time from the same validated content accessors the
 * pages use. Single new file; no shared files touched.
 */
const WORDS_PER_MINUTE = 200;

function countWords(text: string): number {
  const plain = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~-]/g, ' ');
  return plain.split(/\s+/).filter(Boolean).length;
}

export const GET: APIRoute = () => {
  const readingTime = projects
    .filter((p) => !p.sample && !p.confidential)
    .map((p) => {
      const words = countWords(`${p.summary} ${p.body}`);
      return {
        projectId: p.id,
        projectTitle: p.title,
        words,
        readingMinutes: Math.max(1, Math.ceil(words / WORDS_PER_MINUTE)),
      };
    });
  const body = {
    name: profile.name,
    wordsPerMinute: WORDS_PER_MINUTE,
    count: readingTime.length,
    totalWords: readingTime.reduce((sum, entry) => sum + entry.words, 0),
    readingTime,
  };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
