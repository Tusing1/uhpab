import {z} from 'zod';
import {APPENDIX_VAULT_BYTES,prepareRestoredAppendixAsset,validateAppendixRaster,type AppendixAsset} from '@/lib/appendixAssets';
import type {RasterDecoder} from '@/lib/researchRaster';
import {verifyAppendixTransferManifest,type AppendixObjectHeader} from './appendixTransferManifest';
import type {AppendixTransferPlan} from './appendixTransferPlan';
import type {ArchivedProjectRevision,RevisionScope} from './revisionArchive';

export const APPENDIX_SYNC_CLIENT_ENGINE='private-appendix-sync-client-1';
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const scopeSchema=z.object({ownerId:z.string().uuid(),projectId:z.string().uuid()}).strict();
const receiptSchema=scopeSchema.extend({inputId:hash,manifestId:hash,status:z.literal('verified'),verifiedAt:z.string().datetime({offset:true})}).strict();
export type AppendixSyncReceipt=Readonly<z.infer<typeof receiptSchema>>;
export type AppendixTransportOptions={signal?:AbortSignal};
const stateSchema=z.object({input:z.unknown(),manifest:z.unknown(),manifestId:hash,verified:z.array(hash).max(60),receipt:receiptSchema.nullable()}).strict();
export type AppendixSyncTransport={
  reserve(scope:RevisionScope,manifest:unknown,options?:AppendixTransportOptions):Promise<unknown>;
  status(scope:RevisionScope,inputId:string,manifestId:string,options?:AppendixTransportOptions):Promise<unknown>;
  put(scope:RevisionScope,inputId:string,manifestId:string,sha256:string,file:Blob,options?:AppendixTransportOptions):Promise<unknown>;
  complete(scope:RevisionScope,inputId:string,manifestId:string,options?:AppendixTransportOptions):Promise<unknown>;
  download(scope:RevisionScope,inputId:string,manifestId:string,sha256:string,options?:AppendixTransportOptions):Promise<Blob>;
};
type Options={sessionOwner():Promise<string|null>;saveAsset(asset:AppendixAsset):Promise<void>;decodeRaster?:RasterDecoder};
type Operation={signal?:AbortSignal;onProgress?:(value:{verified:number;total:number;phase:'sending'|'restoring'})=>void};

/** Dormant protocol: no configured endpoint, auth persistence, background upload or deletion. */
export function createAppendixSyncClient(transport:AppendixSyncTransport,options:Options){
  function operation(context:RevisionScope,settings:Operation){
    const scope=Object.freeze(scopeSchema.parse(context));
    const active=async()=>{
      if(settings.signal?.aborted)throw new DOMException('Attachment transfer cancelled. Existing files are retained.','AbortError');
      if(await options.sessionOwner()!==scope.ownerId)throw new Error('Your owner sign-in changed. No transfer or restoration was confirmed.');
      if(settings.signal?.aborted)throw new DOMException('Attachment transfer cancelled. Existing files are retained.','AbortError');
    };
    const request=async<T>(run:()=>Promise<T>)=>{await active();const value=await run();await active();return value;};
    const receipt=(value:unknown,inputId:string,manifestId:string)=>{
      const result=receiptSchema.parse(value);
      if(result.ownerId!==scope.ownerId||result.projectId!==scope.projectId||result.inputId!==inputId||result.manifestId!==manifestId)throw new Error('The transfer receipt belongs to another saved document.');
      return Object.freeze(result);
    };
    const state=async(value:unknown,inputId:string,manifestId:string)=>{
      const data=stateSchema.parse(value),checked=await verifyAppendixTransferManifest(data.manifest,data.input,scope);await active();
      if(checked.copy.inputId!==inputId||checked.manifestId!==manifestId||data.manifestId!==manifestId)throw new Error('The server returned a different attachment manifest.');
      const hashes=new Set(checked.manifest.objects.map(item=>item.sha256));
      if(new Set(data.verified).size!==data.verified.length||data.verified.some(sha=>!hashes.has(sha))||data.receipt&&data.verified.length!==hashes.size)throw new Error('The server returned incomplete or unknown file confirmations.');
      return {...checked,verified:new Set(data.verified),receipt:data.receipt?receipt(data.receipt,inputId,manifestId):null};
    };
    const file=async(blob:Blob,header:AppendixObjectHeader)=>{
      if(!(blob instanceof Blob)||blob.size!==header.byteLength)throw new Error('The received image has the wrong byte length.');
      const image=await validateAppendixRaster(blob,{decodeRaster:options.decodeRaster});await active();
      if(image.sha256!==header.sha256||image.mimeType!==header.mimeType||image.width!==header.width||image.height!==header.height)throw new Error('The received image failed its exact-file check.');
      return blob;
    };
    return {scope,active,request,receipt,state,file};
  }
  return {
    engine:APPENDIX_SYNC_CLIENT_ENGINE,
    async send(context:RevisionScope,input:ArchivedProjectRevision,plan:AppendixTransferPlan,settings:Operation={}){
      const op=operation(context,settings);await op.active();
      const checked=await verifyAppendixTransferManifest(plan.manifest,input,op.scope);await op.active();
      if(checked.manifestId!==plan.manifestId||plan.objects.length!==checked.manifest.objects.length)throw new Error('The prepared file list has changed. Prepare this saved version again.');
      const files=new Map<string,Blob>();
      for(const header of checked.manifest.objects){
        const matches=plan.objects.filter(item=>item.sha256===header.sha256);
        if(matches.length!==1)throw new Error('A prepared file is missing or duplicated.');
        files.set(header.sha256,await op.file(matches[0].file,header));
      }
      const saved=await op.state(await op.request(()=>transport.reserve(op.scope,checked.manifest,{signal:settings.signal})),input.inputId,plan.manifestId);
      let verified=saved.verified.size;const total=files.size;
      settings.onProgress?.({verified,total,phase:'sending'});
      if(saved.receipt)return saved.receipt;
      for(const header of checked.manifest.objects){
        if(saved.verified.has(header.sha256))continue;
        const file=new Blob([files.get(header.sha256)!],{type:header.mimeType});
        const response=await op.request(()=>transport.put(op.scope,input.inputId,plan.manifestId,header.sha256,file,{signal:settings.signal}));
        const result=z.object({sha256:hash,verified:z.literal(true)}).strict().parse(response);
        if(result.sha256!==header.sha256)throw new Error('The wrong attachment was confirmed. Retry without changing this saved copy.');
        verified++;settings.onProgress?.({verified,total,phase:'sending'});
      }
      return op.receipt(await op.request(()=>transport.complete(op.scope,input.inputId,plan.manifestId,{signal:settings.signal})),input.inputId,plan.manifestId);
    },
    async restore(context:RevisionScope,inputId:string,manifestId:string,settings:Operation={}){
      hash.parse(inputId);hash.parse(manifestId);const op=operation(context,settings);await op.active();
      const saved=await op.state(await op.request(()=>transport.status(op.scope,inputId,manifestId,{signal:settings.signal})),inputId,manifestId);
      if(!saved.receipt)throw new Error('This copy has not finished transferring. Its complete restoration is unavailable.');
      const files=new Map<string,Blob>();const total=saved.manifest.objects.length;
      settings.onProgress?.({verified:0,total,phase:'restoring'});
      for(const header of saved.manifest.objects){
        const blob=await op.request(()=>transport.download(op.scope,inputId,manifestId,header.sha256,{signal:settings.signal}));
        files.set(header.sha256,await op.file(blob,header));settings.onProgress?.({verified:files.size,total,phase:'restoring'});
      }
      // Check every file and construct bounded previews before writing anything to this device.
      const assets=new Map<string,AppendixAsset>();let bytes=0;
      for(const ref of saved.manifest.placements){
        if(assets.has(ref.assetId))continue;
        const asset=await prepareRestoredAppendixAsset(op.scope,ref,files.get(ref.sourceSha256)!,files.get(ref.sha256)!,{decodeRaster:options.decodeRaster});await op.active();
        bytes+=asset.original.size+(asset.sourceSha256===asset.sha256?0:asset.file.size)+asset.preview.size;
        if(bytes>APPENDIX_VAULT_BYTES)throw new Error('This restored copy exceeds the device image budget. Nothing was removed.');
        assets.set(asset.id,asset);
      }
      for(const asset of assets.values())await op.request(()=>options.saveAsset(asset));
      await op.active();
      return Object.freeze({status:'restored-on-device' as const,input:saved.copy,manifest:saved.manifest,receipt:saved.receipt,assets:assets.size});
    },
  };
}
