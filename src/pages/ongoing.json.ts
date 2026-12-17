import type { APIRoute } from 'astro';
import { education, experience, profile, projects } from '../lib/content';

/**
 * /ongoing.json — everything currently in progress across the published,
 * non-sample content: projects, experience and education with no end date
 * (confidential projects excluded), newest start first within each kind.
 * Generated at build time from the same validated content accessors the
 * pages use. Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const ongoingProjects = projects
    .filter((p) => !p.sample && !p.confidential && !p.endDate)
    .map((p) => ({
      projectId: p.id,
      projectTitle: p.title,
      status: p.status,
      role: p.role,
      category: p.category,
      startDate: p.startDate,
    }));
  const ongoingExperience = experience
    .filter((e) => !e.sample && !e.endDate)
    .map((e) => ({
      experienceId: e.id,
      role: e.role,
      organisation: e.organisation,
      startDate: e.startDate,
    }));
  const ongoingEducation = education
    .filter((e) => !e.sample && !e.endDate)
    .map((e) => ({
      educationId: e.id,
      qualification: e.qualification,
      institution: e.institution,
      startDate: e.startDate,
    }));
  const body = {
    name: profile.name,
    count: ongoingProjects.length + ongoingExperience.length + ongoingEducation.length,
    projects: ongoingProjects,
    experience: ongoingExperience,
    education: ongoingEducation,
  };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
