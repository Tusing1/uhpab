import { newChapterWorkspace } from '@/lib/chapterWorkspace';
import { mergeActiveWriting, updateProjectStudyWorkspace } from '@/lib/projectWritingFlow';
import type { assistedChapterDraft } from '@/lib/assistedChapterDraft';
import type examples from './phase40-cases.json';

export type Example = typeof examples[number];

// Only fictitious sites and public abstracts. No project ID or saved student writing.
export function exampleWorkspace(example: Example) {
  const { title, pmid, doi, citation, notes, reference, objectives, journal, volume } = example;
  const workspace = newChapterWorkspace('phase40','proposal','chapter2',title,['introduction','body']);
  workspace.context.objectiveCount = String(objectives.length);
  workspace.context.objectives = objectives.join('\n');
  workspace.sources = [{
    id:'pubmed-'+pmid, pmid, notes, authors:reference.split(' (')[0], year:citation.match(/\d{4}/)![0],
    title:reference.split(/\(\d{4}\)\. /)[1].split('. '+journal)[0],
    journal, volume, location:'Abstract', intendedUse:'introduction', citationText:citation,
    apaReference:reference+' https://doi.org/'+doi, url:'https://pubmed.ncbi.nlm.nih.gov/'+pmid+'/'
  }];
  return workspace;
}

export function exampleManuscript(draft: Awaited<ReturnType<typeof assistedChapterDraft>>) {
  const form = updateProjectStudyWorkspace({title:draft.workspace.topic,chapters:{},progress:{}}, draft.workspace);
  return mergeActiveWriting(form,'proposal','chapter2','introduction',draft.text,false);
}
