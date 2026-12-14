import { profile } from './content';
import { withBase } from './paths';

export type JsonLd = Record<string, unknown>;

export function abs(site: URL, path: string): string {
  return new URL(withBase(path), site).href;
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
  const [locality, country] = profile.location.split(',').map((part) => part.trim());
  const sameAs = Object.values(profile.socials ?? {}).filter(
    (url): url is string => typeof url === 'string' && url.trim().length > 0,
  );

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
    address: {
      '@type': 'PostalAddress',
      addressLocality: locality,
      ...(country ? { addressCountry: country } : {}),
    },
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
