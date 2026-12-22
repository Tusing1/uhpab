import {publishedStudy,topicPhrases} from './publicStudies';
import {addStudies,citedStudies,usableStudy} from './apaEvidence';
import {contextualStudy} from './evidenceRepair';
import type {ChapterSource} from './chapterWorkspace';

export async function readingList(title:string,ids:string[],signal:AbortSignal){
  if(!ids.length||ids.length>30||ids.some(id=>!/^\d{4,10}$/.test(id)))throw Error('Check the PubMed identifiers.');
  const params=new URLSearchParams({query:'SRC:MED AND ('+ids.map(id=>'EXT_ID:'+id).join(' OR ')+')',format:'json',resultType:'core',pageSize:'30'});
  const terms=topicPhrases(title);
  const response=await fetch('https://www.ebi.ac.uk/europepmc/webservices/rest/search?'+params,{
    signal:AbortSignal.any([signal,AbortSignal.timeout(25000)]),credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'
  });
  if(!response.ok)throw Error('Europe PMC could not load the reading list. No draft was requested.');
  const records=(await response.json())?.resultList?.result;
  if(!Array.isArray(records))throw Error('No publication records returned.');
  const eligible:ChapterSource[]=[];
  for(const record of records){
    const study=publishedStudy(record,terms);
    if(study&&ids.includes(study.pmid!)&&usableStudy(study)&&!contextualStudy(title,study))eligible.push(study);
  }
  const unique=addStudies([],eligible);
  const papers=citedStudies(unique,unique.map(s=>s.citationText).join(' '));
  return papers.sort((a,b)=>ids.indexOf(a.pmid!)-ids.indexOf(b.pmid!));
}
