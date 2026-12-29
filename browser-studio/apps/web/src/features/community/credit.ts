import type { Project } from '@openhiggsfield/contracts';
import { filmProject, type Film } from '../../kit/films.ts';

export const STUDIO_HANDLE = 'studio-library';
export const STUDIO_NAME = 'Studio Library';

// Treat imported credits as plain text. A snapshot must never supply a URL or a local asset reference.
export function creditOf(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 250) : '';
}

export function withCredit(project: Project, author: string): Project {
  return { ...project, extras: { ...project.extras, communityCredit: creditOf(author) } };
}

export function exampleProject(film: Film) {
  return withCredit(filmProject(film), film.title + ' · ' + STUDIO_NAME);
}
