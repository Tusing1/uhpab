import {z} from 'zod';
import {getAppendixSections} from '@/data/researchGuidelineRules';
import {APPENDIX_VAULT_BYTES,loadAppendixAsset,parseAppendixImages,validateAppendixRaster,type AppendixAsset} from '@/lib/appendixAssets';
import {RESEARCH_WORD_LIMITS} from '@/lib/documentFilePolicy';
import type {RasterDecoder} from '@/lib/researchRaster';
import {regionalDiplomaPack} from './curriculumPacks';
import {verifyArchivedProjectRevision,type ArchivedProjectRevision,type RevisionScope} from './revisionArchive';
import {verifyAppendixTransferManifest,APPENDIX_TRANSFER_ENGINE,type AppendixTransferManifest,type AppendixObjectHeader} from './appendixTransferManifest';

export {APPENDIX_TRANSFER_ENGINE} from './appendixTransferManifest';
type TransferObject=Omit<AppendixObjectHeader,'roles'>&{roles:readonly ('original'|'working')[];file:Blob};
export type AppendixTransferPlan={
  manifestId:string;
  manifest:AppendixTransferManifest;
  objects:readonly Readonly<TransferObject>[];
  status:'prepared-on-device';
  cloudStatus:'not-uploaded';
};
type Options={sessionOwner():Promise<string|null>;loadAsset?:typeof loadAppendixAsset;decodeRaster?:RasterDecoder;signal?:AbortSignal;
  onProgress?:(progress:{checked:number;total:number})=>void};

const chaptersSchema=z.record(z.string(),z.unknown());
const identifier=z.string().min(1).max(200).refine(value=>value.trim().length>0);
const scopeSchema=z.object({ownerId:identifier,projectId:identifier}).strict();
function references(chapters:unknown){return parseAppendixImages(chaptersSchema.parse(chapters??{})._appendixAttachments);}

/** The existing archive keeps JSON, not binary images. Never present missing files as a complete cloud copy. */
export function assertCloudArchiveAttachmentSupport(chapters:unknown){
  if(references(chapters).length)throw new Error('Appendix image files are still on this device. Cloud history cannot keep a complete copy until image syncing is available. Your draft and originals are unchanged.');
}

/** Prepare only: no transport, upload permission, credential storage or source mutation. */
export async function prepareAppendixTransferPlan(input:ArchivedProjectRevision,scope:RevisionScope,options:Options):Promise<AppendixTransferPlan>{
  const parsed=scopeSchema.safeParse(scope);
  if(!parsed.success)throw new Error('Open the document in its owner project before preparing attachment files.');
  const context=Object.freeze(parsed.data);
  async function active(){
    if(options.signal?.aborted)throw new DOMException('Attachment preparation cancelled. No files were uploaded.','AbortError');
    if(await options.sessionOwner()!==context.ownerId)throw new Error('The owner sign-in changed or is unavailable. No attachment plan was returned.');
    if(options.signal?.aborted)throw new DOMException('Attachment preparation cancelled. No files were uploaded.','AbortError');
  }
  await active();
  const copy=await verifyArchivedProjectRevision(input,context);await active();
  if(copy.snapshot.binding.curriculumPackId!==regionalDiplomaPack.id||copy.snapshot.binding.curriculumPackVersion!==regionalDiplomaPack.version)throw new Error('Attachment rules differ from this saved version. No files were prepared.');
  const type=z.enum(['proposal','report']).parse(copy.snapshot.original.type),refs=references(copy.snapshot.original.chapters).map(ref=>Object.freeze(ref));
  const allowed=Object.keys(getAppendixSections(type));
  if(refs.some(ref=>!allowed.includes(ref.appendixKey)))throw new Error('An image belongs to an appendix not allowed for this document type. Nothing was prepared.');
  const uniqueRefs=[...new Map(refs.map(ref=>[ref.assetId,ref])).values()],assets=new Map<string,AppendixAsset>();
  const sizes=new Map<string,number>();
  const reserve=(sha256:string,file:Blob)=>{
    if(!(file instanceof Blob)||!file.size||file.size>RESEARCH_WORD_LIMITS.bytes)throw new Error('An appendix source file exceeds the supported image budget or is unavailable.');
    const previous=sizes.get(sha256);
    if(previous!==undefined&&previous!==file.size)throw new Error('Copies of the same image have different byte lengths. Reattach the checked original.');
    sizes.set(sha256,file.size);
    if([...sizes.values()].reduce((sum,size)=>sum+size,0)>APPENDIX_VAULT_BYTES)throw new Error('Original and working image files exceed the 24 MB preparation budget. No files were uploaded or removed.');
  };
  for(const ref of uniqueRefs){
    await active();const asset=await (options.loadAsset??loadAppendixAsset)(context,ref);await active();
    if(!asset)throw new Error('An appendix image is missing on this device. Reattach the original before preparing a complete copy.');
    if(asset.ownerId!==context.ownerId||asset.projectId!==context.projectId||asset.id!==ref.assetId||asset.sha256!==ref.sha256||asset.sourceSha256!==ref.sourceSha256)throw new Error('An appendix file belongs to another project or differs from its saved reference.');
    // Capture immutable Blob references before asynchronous checks; never retain the mutable loader object.
    const retained={...asset};assets.set(ref.assetId,retained);reserve(ref.sourceSha256,retained.original);reserve(ref.sha256,retained.file);
  }
  const objects=new Map<string,TransferObject>();
  let checked=0;const total=uniqueRefs.reduce((sum,ref)=>sum+(assets.get(ref.assetId)!.original===assets.get(ref.assetId)!.file?1:2),0);
  options.onProgress?.({checked,total});
  for(const ref of uniqueRefs){
    const asset=assets.get(ref.assetId)!;
    let original:Awaited<ReturnType<typeof validateAppendixRaster>>|undefined;
    for(const role of ['original','working'] as const){
      await active();const file=role==='original'?asset.original:asset.file;
      const image=role==='working'&&file===asset.original?original!:await validateAppendixRaster(file,{decodeRaster:options.decodeRaster});await active();
      if(role==='original')original=image;
      const expected=role==='original'?ref.sourceSha256:ref.sha256;
      if(image.sha256!==expected||role==='working'&&(image.mimeType!==ref.mimeType||image.width!==ref.width||image.height!==ref.height||file.size!==ref.byteLength))throw new Error('An appendix file changed or differs from its checked image reference. Reattach it before continuing.');
      const existing=objects.get(expected),roles=Object.freeze((['original','working'] as const).filter(item=>item===role||existing?.roles.includes(item)));
      objects.set(expected,{sha256:expected,mimeType:image.mimeType,byteLength:file.size,width:image.width,height:image.height,roles,file:existing?.file??file});
      if(role==='original'||file!==asset.original){checked++;options.onProgress?.({checked,total});}
    }
  }
  // A repeated placement must agree too; do not let first/last Map entries hide conflicting metadata.
  for(const ref of refs){const file=objects.get(ref.sha256);if(!file||file.mimeType!==ref.mimeType||file.width!==ref.width||file.height!==ref.height||file.byteLength!==ref.byteLength)throw new Error('Repeated image placements disagree about their checked file.');}
  const files=Object.freeze([...objects.values()].sort((a,b)=>a.sha256<b.sha256?-1:a.sha256>b.sha256?1:0).map(file=>Object.freeze(file)));
  const manifest=Object.freeze({schemaVersion:1 as const,engineVersion:APPENDIX_TRANSFER_ENGINE,...context,inputId:copy.inputId,
    placements:Object.freeze(refs.map(ref=>Object.freeze({...ref}))),
    objects:Object.freeze(files.map(file=>Object.freeze({sha256:file.sha256,mimeType:file.mimeType,byteLength:file.byteLength,width:file.width,height:file.height,roles:file.roles}))),
    totals:Object.freeze({placements:refs.length,placedImageBytes:refs.reduce((sum,ref)=>sum+ref.byteLength,0),uniqueFiles:files.length,
      transferBytes:files.reduce((sum,file)=>sum+file.byteLength,0),wordFileLimitBytes:RESEARCH_WORD_LIMITS.bytes}),
  });
  const verified=await verifyAppendixTransferManifest(manifest,copy,context);await active();
  return Object.freeze({manifestId:verified.manifestId,manifest:verified.manifest,objects:files,status:'prepared-on-device' as const,cloudStatus:'not-uploaded' as const});
}
