import { profile } from './content';
import { withBase } from './paths';

export type JsonLd = Record<string, unknown>;

export function abs(site: URL, path: string): string {
  return new URL(withBase(path), site).href;
}

/**
 * The profile's social URLs, trimmed and deduped — the single source for
 * both JSON-LD sameAs (below) and BaseLayout's <link rel="me"> tags, so
 * the two can never drift. Guards a missing socials object (admin-edited
 * JSON could drop it) instead of throwing on Object.values(undefined).
 */
export function profileSocialUrls(): string[] {
  return [
    ...new Set(
      Object.values(profile.socials ?? {})
        .filter((url): url is string => typeof url === 'string' && url.trim().length > 0)
        .map((url) => url.trim()),
    ),
  ];
}

export function personId(site: URL): string {
  return new URL('#person', abs(site, '/')).href;
}

export function websiteId(site: URL): string {
  return new URL('#website', abs(site, '/')).href;
}

export function websiteLd(site: URL): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': websiteId(site),
    url: abs(site, '/'),
    name: profile.name,
    inLanguage: 'en',
    publisher: { '@id': personId(site) },
  };
}

export function personLd(
  site: URL,
  opts?: {
    description?: string;
    alumniOf?: { '@type': 'EducationalOrganization'; name: string }[];
  },
): JsonLd {
  // Location is free text from the admin ("Cairo, Egypt" today, but a
  // three-part "New Cairo, Cairo, Egypt" is just as plausible): the last
  // comma segment is the country and everything before it is the locality.
  // Taking segments [0] and [1] instead would report the middle segment
  // as the country and silently drop the real one. Empty segments (a
  // leading/trailing/doubled comma) are dropped so no blank
  // addressLocality is ever emitted.
  const locationParts = profile.location
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  const country = locationParts.length > 1 ? locationParts[locationParts.length - 1] : undefined;
  const locality = (country ? locationParts.slice(0, -1) : locationParts).join(', ');
  const sameAs = profileSocialUrls();

  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': personId(site),
    name: profile.name,
    jobTitle: 'Mechatronics Engineer',
    description: opts?.description ?? profile.headline,
    url: abs(site, '/'),
    image: abs(site, '/og-home.png'),
    email: profile.email,
    ...(locality
      ? {
          address: {
            '@type': 'PostalAddress',
            addressLocality: locality,
            ...(country ? { addressCountry: country } : {}),
          },
        }
      : {}),
    knowsAbout: profile.categories,
    sameAs,
    ...(opts?.alumniOf && opts.alumniOf.length > 0 ? { alumniOf: opts.alumniOf } : {}),
  };
}

export function breadcrumbLd(site: URL, trail: [string, string][]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map(([name, path], index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: abs(site, path),
    })),
  };
}

export function personRef(site: URL): JsonLd {
  return {
    '@type': 'Person',
    '@id': personId(site),
    name: profile.name,
  };
}
