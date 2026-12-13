import proposalStructure from '@/data/proposalStructure';
import reportStructure from '@/data/reportStructure';
import { projectWorkspaceLinks } from './projectWorkspaceNavigation';

type DocumentType = 'proposal' | 'report';
export type ProjectWritingTarget = { section: string; component: string };

const structureFor = (type: DocumentType) => type === 'report' ? reportStructure : proposalStructure;

function validTarget(type: DocumentType, section: unknown, component?: unknown): ProjectWritingTarget | null {
  const structure = structureFor(type);
  if (typeof section !== 'string' || !Object.prototype.hasOwnProperty.call(structure, section)) return null;
  const data = structure[section];
  const sectionKeys = data.sections ? Object.keys(data.sections) : [];
  const components = (sectionKeys.length ? sectionKeys : ['content'])
    .filter(key => key !== 'researchObjectives' && !/commitment|authorization|copyright/i.test(key));
  const selected = component === undefined ? components[0] : component;
  return typeof selected === 'string' && components.includes(selected) ? { section, component: selected } : null;
}

// A URL selects the entry section only; it never writes over the saved resume point.
export function projectWritingTarget(type: DocumentType, search: string, resume?: unknown): ProjectWritingTarget | null {
  const params = new URLSearchParams(search);
  const explicit = validTarget(type, params.get('section'), params.has('component') ? params.get('component') : undefined);
  if (explicit) return explicit;
  if (!resume || typeof resume !== 'object' || !('section' in resume) || !('component' in resume)) return null;
  return validTarget(type, resume.section, resume.component);
}

export function projectWritingSearch(type: DocumentType, search: string, section: string, component: string): string {
  const params = new URLSearchParams(search);
  const target = validTarget(type, section, component);
  if (!target) return params.toString();
  params.set('section', target.section);
  params.set('component', target.component);
  return params.toString();
}

export function projectSectionLinks(project: { id: string; type: DocumentType }) {
  const editor = projectWorkspaceLinks(project).find(link => link.area === 'write');
  if (!editor) return [];
  return Object.entries(structureFor(project.type)).flatMap(([section, data]) => {
    const target = validTarget(project.type, section);
    if (!target) return [];
    const params = new URLSearchParams(target);
    return [{ ...target, title: data.title, to: `${editor.to}?${params}` }];
  });
}

export function savedWritingSection(type: DocumentType, resume: unknown) {
  const target = projectWritingTarget(type, '', resume);
  if (!target) return null;
  const part = structureFor(type)[target.section];
  return part.sections?.[target.component]?.title || part.title;
}
