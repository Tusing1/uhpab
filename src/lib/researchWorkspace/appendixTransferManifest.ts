import {z} from 'zod';
import {getAppendixSections} from '@/data/researchGuidelineRules';
import {APPENDIX_VAULT_BYTES,parseAppendixImages,type AppendixImageRef} from '@/lib/appendixAssets';
import {RESEARCH_IMAGE_LIMITS,RESEARCH_WORD_LIMITS} from '@/lib/documentFilePolicy';
import {regionalDiplomaPack} from './curriculumPacks';
import {verifyArchivedProjectRevision,type RevisionScope} from './revisionArchive';

export const APPENDIX_TRANSFER_ENGINE='private-appendix-transfer-plan-1';
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const identifier=z.string().min(1).max(200).refine(value=>value.trim().length>0);
const role=z.enum(['original','working']);
const headerSchema=z.object({sha256:hash,mimeType:z.enum(['image/png','image/jpeg']),
  byteLength:z.number().int().positive().max(RESEARCH_WORD_LIMITS.bytes),
  width:z.number().int().positive().max(RESEARCH_IMAGE_LIMITS.edge),height:z.number().int().positive().max(RESEARCH_IMAGE_LIMITS.edge),
  roles:z.array(role).min(1).max(2),
}).strict();
export type AppendixObjectHeader=Readonly<Omit<z.infer<typeof headerSchema>,'roles'>&{roles:readonly ('original'|'working')[]}>;
const schema=z.object({schemaVersion:z.literal(1),engineVersion:z.literal(APPENDIX_TRANSFER_ENGINE),
  ownerId:identifier,projectId:identifier,inputId:hash,placements:z.array(z.unknown()).max(RESEARCH_IMAGE_LIMITS.count),
  objects:z.array(headerSchema).max(RESEARCH_IMAGE_LIMITS.count*2),
  totals:z.object({placements:z.number().int().nonnegative(),placedImageBytes:z.number().int().nonnegative(),
    uniqueFiles:z.number().int().nonnegative(),transferBytes:z.number().int().nonnegative().max(APPENDIX_VAULT_BYTES),
    wordFileLimitBytes:z.literal(RESEARCH_WORD_LIMITS.bytes),}).strict(),
}).strict();
export type AppendixTransferManifest=Readonly<Omit<z.infer<typeof schema>,'placements'|'objects'|'totals'>&{
  placements:readonly Readonly<AppendixImageRef>[];objects:readonly AppendixObjectHeader[];totals:Readonly<z.infer<typeof schema>['totals']>;
}>;

/** One wire contract for preparation, independent server checks and restoration. No bytes or credentials. */
export async function verifyAppendixTransferManifest(value:unknown,input:unknown,scope:RevisionScope){
  const copy=await verifyArchivedProjectRevision(input,scope),parsed=schema.parse(value);
  if(parsed.ownerId!==scope.ownerId||parsed.projectId!==scope.projectId||parsed.inputId!==copy.inputId)throw new Error('The attachment manifest belongs to a different saved document.');
  if(copy.snapshot.binding.curriculumPackId!==regionalDiplomaPack.id||copy.snapshot.binding.curriculumPackVersion!==regionalDiplomaPack.version)throw new Error('The saved document uses different attachment rules.');
  const chapters=z.record(z.string(),z.unknown()).parse(copy.snapshot.original.chapters??{});
  const refs=parseAppendixImages(parsed.placements),expected=parseAppendixImages(chapters._appendixAttachments);
  const allowed=Object.keys(getAppendixSections(z.enum(['proposal','report']).parse(copy.snapshot.original.type)));
  if(JSON.stringify(refs)!==JSON.stringify(expected)||refs.some(ref=>!allowed.includes(ref.appendixKey)))throw new Error('Attachment placements do not match the exact saved document.');
  const roles=new Map<string,Set<'original'|'working'>>();
  for(const ref of refs){
    if((ref.processing==='original')!==(ref.sha256===ref.sourceSha256))throw new Error('The original and working image records disagree.');
    for(const [sha,kind] of [[ref.sourceSha256,'original'],[ref.sha256,'working']] as const){
      const set=roles.get(sha)??new Set();set.add(kind);roles.set(sha,set);
    }
  }
  const objects=parsed.objects.map(item=>Object.freeze({...item,roles:Object.freeze([...item.roles])}));
  if(objects.length!==roles.size||objects.some((item,index)=>item.width*item.height>RESEARCH_IMAGE_LIMITS.pixels||
    index>0&&objects[index-1].sha256>=item.sha256||
    JSON.stringify(item.roles)!==JSON.stringify((['original','working'] as const).filter(kind=>roles.get(item.sha256)?.has(kind)))))throw new Error('Attachment file records are missing, duplicated or not canonical.');
  const byHash=new Map(objects.map(item=>[item.sha256,item]));
  for(const ref of refs){const item=byHash.get(ref.sha256);if(!item||item.mimeType!==ref.mimeType||item.width!==ref.width||item.height!==ref.height||item.byteLength!==ref.byteLength)throw new Error('An image placement differs from its file record.');}
  const totals={placements:refs.length,placedImageBytes:refs.reduce((sum,ref)=>sum+ref.byteLength,0),uniqueFiles:objects.length,
    transferBytes:objects.reduce((sum,item)=>sum+item.byteLength,0),wordFileLimitBytes:RESEARCH_WORD_LIMITS.bytes};
  if(JSON.stringify(parsed.totals)!==JSON.stringify(totals)||totals.transferBytes>APPENDIX_VAULT_BYTES)throw new Error('The attachment totals are incorrect or exceed the preparation budget.');
  const manifest=Object.freeze({schemaVersion:1 as const,engineVersion:APPENDIX_TRANSFER_ENGINE,ownerId:parsed.ownerId,projectId:parsed.projectId,inputId:parsed.inputId,
    placements:Object.freeze(refs.map(ref=>Object.freeze(ref))),objects:Object.freeze(objects),totals:Object.freeze(totals)});
  const bytes=new TextEncoder().encode(JSON.stringify(manifest));
  const manifestId=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),byte=>byte.toString(16).padStart(2,'0')).join('');
  return Object.freeze({manifest,manifestId,copy});
}
