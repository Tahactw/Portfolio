import type { APIRoute } from 'astro';
import { certificates, profile } from '../lib/content';

/**
 * /expiry.json — expiry status for every published, non-sample
 * certificate, soonest expiry first (certificates without an expiry
 * date last), so renewal reminders and other agents do not have to
 * scrape the certificates page. Status and days remaining are computed
 * at build time from the same validated content accessors the pages
 * use. Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const entries = certificates
    .filter((c) => c.sample !== true)
    .map((c) => {
      const expiry = c.expiryDate ? new Date(`${c.expiryDate}T00:00:00Z`) : null;
      const daysUntilExpiry = expiry
        ? Math.round((expiry.getTime() - today.getTime()) / 86_400_000)
        : null;
      return {
        id: c.id,
        title: c.title,
        issuer: c.issuer,
        issueDate: c.issueDate,
        expiryDate: c.expiryDate ?? null,
        status:
          daysUntilExpiry === null
            ? 'no-expiry'
            : daysUntilExpiry < 0
              ? 'expired'
              : daysUntilExpiry <= 90
                ? 'expiring-soon'
                : 'valid',
        daysUntilExpiry,
      };
    })
    .sort((a, b) =>
      a.expiryDate === null
        ? 1
        : b.expiryDate === null
          ? -1
          : a.expiryDate.localeCompare(b.expiryDate),
    );
  const body = {
    name: profile.name,
    generatedAt: today.toISOString().slice(0, 10),
    count: entries.length,
    entries,
  };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
