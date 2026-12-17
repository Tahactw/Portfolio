import type { APIRoute } from 'astro';
import { certificates, education, experience, profile, projects } from '../lib/content';

/**
 * /latest.json — the newest published, non-sample entry in each dated
 * collection (project, certificate, experience, education), so a visitor
 * or tool can see what changed most recently at a glance. Confidential
 * projects are never named. Generated at build time from the same
 * validated content accessors the pages use. Single new file; no shared
 * files touched.
 */
export const GET: APIRoute = () => {
  const realProjects = projects.filter((p) => !p.sample && !p.confidential);
  const newestProject = [...realProjects].sort((a, b) =>
    b.startDate.localeCompare(a.startDate),
  )[0];
  const newestCertificate = certificates.filter((c) => !c.sample)[0];
  const newestExperience = experience.filter((e) => !e.sample)[0];
  const newestEducation = education.filter((e) => !e.sample)[0];
  const body = {
    name: profile.name,
    latest: {
      project: newestProject
        ? {
            title: newestProject.title,
            category: newestProject.category,
            status: newestProject.status,
            startDate: newestProject.startDate,
            endDate: newestProject.endDate ?? null,
          }
        : null,
      certificate: newestCertificate
        ? {
            title: newestCertificate.title,
            issuer: newestCertificate.issuer,
            issueDate: newestCertificate.issueDate,
          }
        : null,
      experience: newestExperience
        ? {
            role: newestExperience.role,
            organisation: newestExperience.organisation,
            startDate: newestExperience.startDate,
            endDate: newestExperience.endDate ?? null,
          }
        : null,
      education: newestEducation
        ? {
            qualification: newestEducation.qualification,
            institution: newestEducation.institution,
            startDate: newestEducation.startDate,
            endDate: newestEducation.endDate ?? null,
          }
        : null,
    },
  };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
