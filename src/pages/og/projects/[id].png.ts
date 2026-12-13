/**
 * Build-time endpoint: one 1200×630 PNG per published project at
 * /og/projects/<id>.png. Static output, so Astro renders these
 * during `astro build` and they deploy as plain files.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { profile, projects } from '../../../lib/content';
import { renderProjectOgCard } from '../../../lib/og-card';
import type { Project } from '../../../lib/types';

export const getStaticPaths: GetStaticPaths = () =>
  projects.map((project) => ({
    params: { id: project.id },
    props: { project },
  }));

export const GET: APIRoute = async ({ props }) => {
  const png = await renderProjectOgCard(props.project as Project, profile);
  return new Response(new Uint8Array(png), {
    headers: { 'Content-Type': 'image/png' },
  });
};
