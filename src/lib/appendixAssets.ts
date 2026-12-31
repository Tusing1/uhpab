import {z} from 'zod';
import {imageSize} from 'image-size';
import {RESEARCH_IMAGE_LIMITS,RESEARCH_WORD_LIMITS} from './documentFilePolicy';
import {decodeBrowserRaster,type RasterDecoder} from './researchRaster';

const hash=z.string().regex(/^[a-f0-9]{64}$/);
const reference=z.object({
  id:z.string().uuid(),assetId:z.string().regex(/^[a-f0-9]{64}:[a-f0-9]{64}$/),
  sha256:hash,sourceSha256:hash,appendixKey:z.string().min(1).max(80),caption:z.string().max(200),
  mimeType:z.enum(['image/png','image/jpeg']),width:z.number().int().positive(),height:z.number().int().positive(),
  byteLength:z.number().int().positive().max(RESEARCH_WORD_LIMITS.bytes),processing:z.enum(['original','compact']),storage:z.literal('device-only'),
}).strict();
export type AppendixImageRef=z.infer<typeof reference>;
export type AppendixContext={ownerId:string;projectId:string};
export type AppendixAsset={ownerId:string;projectId:string;id:string;sourceSha256:string;sha256:string;fileName:string;file:Blob;original:Blob;preview:Blob};
export type ExportMap={file:File;caption:string};
export type ResolvedAppendixImage={reference:AppendixImageRef;bytes:Uint8Array};
type RasterOptions={decodeRaster?:RasterDecoder};
export const APPENDIX_IMAGE_BYTES=9_000_000;
export const APPENDIX_VAULT_BYTES=24_000_000;
const DB='uhpab-project-appendix-assets',STORE='assets';
const contextSchema=z.object({ownerId:z.string().min(1).max(200),projectId:z.string().min(1).max(200)});
const digest=async(bytes:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes).buffer)),byte=>byte.toString(16).padStart(2,'0')).join('');
const validContext=(context:AppendixContext)=>{if(!contextSchema.safeParse(context).success)throw new Error('Open this appendix from the project owner account.');return context;};
const payloadBytes=(asset:AppendixAsset)=>asset.original.size+(asset.sourceSha256===asset.sha256?0:asset.file.size)+asset.preview.size;

export function parseAppendixImages(input:unknown):AppendixImageRef[]{
  if(input===undefined)return [];
  const result=z.array(reference).max(RESEARCH_IMAGE_LIMITS.count).safeParse(input);
  if(!result.success)throw new Error('The appendix image list needs repair. Your writing has not been changed.');
  const refs=result.data;
  if(new Set(refs.map(ref=>ref.id)).size!==refs.length||refs.some(ref=>ref.assetId!==`${ref.sha256}:${ref.sourceSha256}`||ref.width>RESEARCH_IMAGE_LIMITS.edge||ref.height>RESEARCH_IMAGE_LIMITS.edge||ref.width*ref.height>RESEARCH_IMAGE_LIMITS.pixels))throw new Error('An appendix image record is invalid. Reattach the original file.');
  if(refs.reduce((sum,ref)=>sum+ref.byteLength,0)>APPENDIX_IMAGE_BYTES)throw new Error('Appendix images exceed 9 MB. Choose smaller copies to leave space for text in the 10 MB Word file.');
  if(refs.reduce((sum,ref)=>sum+ref.width*ref.height,0)>RESEARCH_IMAGE_LIMITS.placedPixels)throw new Error('These appendix images exceed the combined image dimensions limit. Choose smaller copies.');
  return refs;
}

export async function validateAppendixRaster(file:Blob,options:RasterOptions={}){
  if(!file.size||file.size>RESEARCH_WORD_LIMITS.bytes)throw new Error('Choose a PNG or JPEG image up to 10 MB.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(!bytes.length||bytes.length>RESEARCH_WORD_LIMITS.bytes)throw new Error('The image exceeds the 10 MB limit.');
  const png=[137,80,78,71,13,10,26,10],mimeType=png.every((byte,index)=>bytes[index]===byte)?'image/png':bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':null;
  if(!mimeType||file.type&&file.type!==mimeType)throw new Error('The file contents must match a PNG or JPEG image.');
  let size:ReturnType<typeof imageSize>;try{size=imageSize(bytes);}catch{throw new Error('The image is damaged or incomplete.');}
  const {width,height}=size;
  if(size.type!==(mimeType==='image/png'?'png':'jpg')||!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||Math.max(width,height)>RESEARCH_IMAGE_LIMITS.edge||width*height>RESEARCH_IMAGE_LIMITS.pixels)throw new Error('This image is too large to process safely. Resize it to at most 12 megapixels first.');
  if(size.orientation!==undefined&&size.orientation!==1)throw new Error('Rotate and save this image before attaching it so its Word orientation is unambiguous.');
  const decoded=await (options.decodeRaster||decodeBrowserRaster)(bytes,mimeType);
  if(decoded.width!==width||decoded.height!==height||decoded.frames!==1)throw new Error('The image could not be verified as one complete frame.');
  return {bytes,mimeType: mimeType as 'image/png'|'image/jpeg',width,height,sha256:await digest(bytes),previewDataUrl:decoded.previewDataUrl};
}

function dataBlob(url:string){
  if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(url)||url.length>2_700_000)throw new Error('The image preview could not be verified.');
  const bytes=Uint8Array.from(atob(url.slice(url.indexOf(',')+1)),letter=>letter.charCodeAt(0));
  if(bytes.length>2_000_000||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw new Error('The image preview is not a bounded JPEG.');
  return new Blob([bytes],{type:'image/jpeg'});
}
async function compact(file:Blob){
  if(typeof createImageBitmap!=='function'||typeof OffscreenCanvas!=='function'||typeof OffscreenCanvas.prototype?.convertToBlob!=='function')throw new Error('This browser cannot create a smaller image copy. Choose Original file; your source has not been changed.');
  const bitmap=await createImageBitmap(file);const scale=Math.min(1,2000/Math.max(bitmap.width,bitmap.height),Math.sqrt(3_000_000/(bitmap.width*bitmap.height)));
  const canvas=new OffscreenCanvas(Math.max(1,Math.floor(bitmap.width*scale)),Math.max(1,Math.floor(bitmap.height*scale))),context=canvas.getContext('2d');
  if(!context){bitmap.close();throw new Error('A smaller image copy could not be created.');}
  try{context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);return await canvas.convertToBlob({type:'image/jpeg',quality:0.88});}
  finally{bitmap.close();canvas.width=1;canvas.height=1;}
}

export async function prepareAppendixImage(file:File,context:AppendixContext,appendixKey:string,processing:'original'|'compact'='original',options:RasterOptions={}){
  validContext(context);
  if(!/\.(png|jpe?g)$/i.test(file.name))throw new Error('Appendix uploads accept PNG and JPEG only.');
  const original=await validateAppendixRaster(file,options);
  if(original.mimeType!==(/\.png$/i.test(file.name)?'image/png':'image/jpeg'))throw new Error('The image extension does not match its contents. Save it as PNG or JPEG before attaching.');
  const candidate=processing==='compact'?await compact(file):file,working=candidate.size<file.size?candidate:file;
  const image=working===file?original:await validateAppendixRaster(working,options);
  const ref:AppendixImageRef={id:crypto.randomUUID(),assetId:`${image.sha256}:${original.sha256}`,sha256:image.sha256,sourceSha256:original.sha256,appendixKey,caption:'',mimeType:image.mimeType,width:image.width,height:image.height,byteLength:working.size,processing:working===file?'original':'compact',storage:'device-only'};
  parseAppendixImages([ref]);
  const asset:AppendixAsset={...context,id:ref.assetId,sourceSha256:original.sha256,sha256:image.sha256,fileName:file.name.slice(0,200),file:working,original:file,preview:image.previewDataUrl?dataBlob(image.previewDataUrl):working};
  return {reference:ref,asset};
}

/** Restore exact retained bytes; previews may be regenerated, but working files are never recompressed. */
export async function prepareRestoredAppendixAsset(context:AppendixContext,reference:AppendixImageRef,original:Blob,file:Blob,options:RasterOptions={}):Promise<AppendixAsset>{
  validContext(context);const ref=parseAppendixImages([reference])[0];
  const source=await validateAppendixRaster(original,options),working=file===original?source:await validateAppendixRaster(file,options);
  if(source.sha256!==ref.sourceSha256||working.sha256!==ref.sha256||working.mimeType!==ref.mimeType||working.width!==ref.width||working.height!==ref.height||file.size!==ref.byteLength)throw new Error('The restored image differs from the saved attachment. No complete restoration was confirmed.');
  return {...context,id:ref.assetId,sourceSha256:source.sha256,sha256:working.sha256,
    fileName:`restored-source-${source.sha256.slice(0,12)}.${source.mimeType==='image/png'?'png':'jpg'}`,
    original,file,preview:working.previewDataUrl?dataBlob(working.previewDataUrl):file};
}

function openDb(){return new Promise<IDBDatabase>((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(new Error('This browser cannot keep appendix files. Your project was not changed.'));return;}
  const request=indexedDB.open(DB,1);let blocked=false;
  request.onupgradeneeded=()=>{const store=request.result.createObjectStore(STORE,{keyPath:['ownerId','projectId','id']});store.createIndex('scope',['ownerId','projectId']);};
  request.onsuccess=()=>{if(blocked){request.result.close();return;}request.result.onversionchange=()=>request.result.close();resolve(request.result);};request.onerror=()=>reject(new Error('Appendix storage could not be opened.'));request.onblocked=()=>{blocked=true;reject(new Error('Close older appendix tabs and retry.'));};
});}
const requestResult=<T>(request:IDBRequest<T>)=>new Promise<T>((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
export async function storeAppendixAsset(asset:AppendixAsset){
  validContext(asset);const db=await openDb();
  try{await new Promise<void>((resolve,reject)=>{
    const transaction=db.transaction(STORE,'readwrite'),store=transaction.objectStore(STORE);let reason='The image could not be stored on this device. Your writing is unchanged.';
    transaction.oncomplete=()=>resolve();transaction.onabort=()=>reject(new Error(reason));transaction.onerror=()=>{reason='This device could not keep the image. Free browser storage or choose a smaller copy.';};
    const query=store.index('scope').getAll(IDBKeyRange.only([asset.ownerId,asset.projectId]));
    query.onsuccess=()=>{try{const records=query.result as AppendixAsset[];if(records.filter(record=>record.id!==asset.id).reduce((sum,record)=>sum+payloadBytes(record),0)+payloadBytes(asset)>APPENDIX_VAULT_BYTES){reason='This project has reached its device image-storage limit. Keep a backup and use smaller image copies.';transaction.abort();return;}store.put(asset);}catch{reason='The image could not be stored on this device. Your writing is unchanged.';transaction.abort();}};
  });}finally{db.close();}
}
export async function loadAppendixAsset(context:AppendixContext,ref:AppendixImageRef):Promise<AppendixAsset|null>{
  validContext(context);const db=await openDb();try{const asset=await requestResult(db.transaction(STORE,'readonly').objectStore(STORE).get([context.ownerId,context.projectId,ref.assetId])) as AppendixAsset|undefined;
    if(!asset)return null;
    if(asset.ownerId!==context.ownerId||asset.projectId!==context.projectId||asset.id!==ref.assetId||asset.sha256!==ref.sha256||asset.sourceSha256!==ref.sourceSha256||!(asset.file instanceof Blob)||!(asset.original instanceof Blob)||!(asset.preview instanceof Blob))throw new Error('The local appendix file does not match this project. Reattach the original.');
    if(await digest(new Uint8Array(await asset.original.arrayBuffer()))!==ref.sourceSha256)throw new Error('The retained original image changed. Reattach the original file.');
    return asset;
  }finally{db.close();}
}
export type AppendixExportContext=AppendixContext&{loadAsset?:typeof loadAppendixAsset;decodeRaster?:RasterDecoder};
export async function resolveAppendixImages(input:unknown,allowedKeys:string[],context?:AppendixExportContext):Promise<ResolvedAppendixImage[]>{
  const refs=parseAppendixImages(input);if(!refs.length)return [];
  if(!context)throw new Error('Open the owner project on the device holding its appendix images before exporting.');validContext(context);
  const result:ResolvedAppendixImage[]=[];
  for(const ref of refs){
    if(!allowedKeys.includes(ref.appendixKey))throw new Error('An attachment belongs to an appendix not allowed for this document type. Move or detach it before export.');
    const asset=await (context.loadAsset||loadAppendixAsset)(context,ref);
    if(!asset)throw new Error('An appendix image is missing on this device. Reattach it before exporting; no incomplete Word file was created.');
    if(asset.ownerId!==context.ownerId||asset.projectId!==context.projectId||asset.id!==ref.assetId)throw new Error('An appendix image belongs to a different project or account. Nothing was exported.');
    const image=await validateAppendixRaster(asset.file,{decodeRaster:context.decodeRaster});
    if(image.sha256!==ref.sha256||image.mimeType!==ref.mimeType||image.width!==ref.width||image.height!==ref.height||asset.file.size!==ref.byteLength)throw new Error('An appendix image changed. Reattach the checked file before exporting.');
    result.push({reference:ref,bytes:image.bytes});
  }
  return result;
}
