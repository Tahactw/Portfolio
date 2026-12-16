/**
 * GitHub Pages cannot set custom HTTP response headers for this static site,
 * so these policies are delivered through meta elements in each document head.
 * A meta CSP must precede script and style resources. Header-only directives,
 * notably frame-ancestors, are ignored in a meta CSP and are not included.
 */
export const PUBLIC_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https://formspree.io; media-src 'self' blob: data:; frame-src https://www.youtube-nocookie.com https://player.vimeo.com; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https://formspree.io; upgrade-insecure-requests";

// img-src matches PUBLIC_CSP: the admin preview renders the real
// ProjectArticle, and withBase passes external https: cover/gallery
// URLs through, so restricting admin images to raw.githubusercontent
// blanked external covers in preview that render fine on the live site.
export const ADMIN_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https://api.github.com; media-src 'self' blob: data:; frame-src https://www.youtube-nocookie.com https://player.vimeo.com; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests";
