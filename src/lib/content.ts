/**
 * Build-time content access. The JSON files in src/content are imported
 * here (so they are part of the build graph — a change rebuilds the site),
 * validated once, and exposed through accessors that already apply the
 * rules every page needs: published-and-not-sample only, sorted,
 * featured-first.
 *
 * The admin panel never touches this module; it reads and writes the same
 * files through the GitHub API, which triggers the rebuild that re-runs this.
 */
import certificatesRaw from '../content/certificates.json';
import educationRaw from '../content/education.json';
import experienceRaw from '../content/experience.json';
import profileRaw from '../content/profile.json';
import projectsRaw from '../content/projects.json';
import skillsRaw from '../content/skills.json';
import testimonialsRaw from '../content/testimonials.json';
import type {
  Certificate,
  EducationItem,
  ExperienceItem,
  Profile,
  Project,
  SkillGroup,
  Testimonial,
} from './types';
import {
  validateCertificates,
  validateEducation,
  validateExperience,
  validateProfile,
  validateProjects,
  validateSkills,
  validateTestimonials,
} from './validate';

export const profile: Profile = validateProfile(profileRaw);

const allProjects: Project[] = validateProjects(projectsRaw);
const allCertificates: Certificate[] = validateCertificates(certificatesRaw);
const allExperience: ExperienceItem[] = validateExperience(experienceRaw);
const allEducation: EducationItem[] = validateEducation(educationRaw);
const allSkills: SkillGroup[] = validateSkills(skillsRaw);
const allTestimonials: Testimonial[] = validateTestimonials(testimonialsRaw);

/* Manual order first; ties broken by startDate, newest first. */
function byOrderThenDate(a: Project, b: Project): number {
  if (a.order !== b.order) return a.order - b.order;
  return (b.startDate ?? '').localeCompare(a.startDate ?? '');
}

function byStartDesc(a: { startDate: string }, b: { startDate: string }): number {
  return b.startDate.localeCompare(a.startDate);
}

/* Honesty rule (truth first): sample/seed content never reaches the
   public site, even if its published flag is toggled on in the admin
   list view (which does not strip `sample`). Editing an item in the
   admin strips the flag — that is what makes it Taha's own and public. */
function isPublic(item: { published: boolean; sample?: boolean }): boolean {
  return item.published && item.sample !== true;
}

export const projects: Project[] = allProjects.filter(isPublic).sort(byOrderThenDate);

export const featuredProjects: Project[] = projects.filter((p) => p.featured);

export function projectById(id: string): Project | undefined {
  return projects.find((p) => p.id === id);
}

export const certificates: Certificate[] = allCertificates
  .filter(isPublic)
  .sort((a, b) => b.issueDate.localeCompare(a.issueDate));

export const featuredCertificates: Certificate[] = certificates.filter((c) => c.featured);

export const experience: ExperienceItem[] = allExperience
  .filter(isPublic)
  .sort(byStartDesc);

export const education: EducationItem[] = allEducation.filter(isPublic).sort(byStartDesc);

/* Skill groups have no `published` flag; the seed `sample` flag is their
   unpublished state. Editing a group in the admin strips the flag, which
   publishes it. A group saved before any skills are added (the admin
   does not require them) is still a draft in effect: publishing it would
   render a bare heading + empty list on About and a dangling "Label:"
   line on Resume, so empty groups stay off the public site until they
   have at least one skill. */
export const skillGroups: SkillGroup[] = allSkills
  .filter((g) => !g.sample && g.skills.length > 0)
  .sort((a, b) => a.order - b.order);

export const testimonials: Testimonial[] = allTestimonials.filter(isPublic);

/** Every tag in use across published projects, for the filter facets. */
export const allProjectTags: string[] = [...new Set(projects.flatMap((p) => p.tags))].sort();

/**
 * Categories that actually contain published projects: the profile
 * vocabulary first (in its order), then any orphan category a published
 * project still uses — renaming or removing a category in the profile
 * must never make its projects unfilterable.
 */
export const activeCategories: string[] = [
  ...profile.categories.filter((c) => projects.some((p) => p.category === c)),
  ...[...new Set(projects.map((p) => p.category))].filter(
    (c) => c && !profile.categories.includes(c),
  ),
];

/** Every skill referenced by published certificates, for the filter chips. */
export const certificateSkills: string[] = [...new Set(certificates.flatMap((c) => c.skills))].sort();
