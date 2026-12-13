import {z} from 'zod';
import {RESEARCH_WORD_LIMITS} from '@/lib/documentFilePolicy';
import type {RevisionScope} from './revisionArchive';
import type {AppendixSyncTransport,AppendixTransportOptions} from './appendixSyncClient';

export const APPENDIX_HTTP_ENGINE='private-appendix-http-1';
const scopeSchema=z.object({ownerId:z.string().uuid(),projectId:z.string().uuid()}).strict();
const hash=z.string().regex(/^[a-f0-9]{64}$/);
const JSON_REQUEST_BYTES=256_000,JSON_REPLY_BYTES=33_000_000;
type Options={endpoint:string;accessToken():Promise<string|null>;fetch?:typeof globalThis.fetch;timeoutMs?:number};
export class AppendixHttpError extends Error {
  constructor(public readonly status:number){
    super(status===401?'Sign in again to continue this exact attachment transfer.':status===403?'This attachment copy is unavailable in your account.':status===413?'This attachment request exceeds the supported size.':'Attachment storage could not confirm this request. Existing files are retained.');
    this.name='AppendixHttpError';
  }
}

async function boundedBytes(response:Response,limit:number){
  const declared=response.headers.get('content-length');
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit)){await response.body?.cancel();throw new Error('The attachment response exceeds its supported size.');}
  if(!response.body)throw new Error('Attachment storage returned an empty response.');
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let length=0;
  try{for(;;){const next=await reader.read();if(next.done)break;length+=next.value.byteLength;if(length>limit)throw new Error('The attachment response exceeds its supported size.');chunks.push(next.value);}}
  catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
  if(declared!==null&&!response.headers.get('content-encoding')&&Number(declared)!==length)throw new Error('The attachment response was incomplete.');
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return bytes;
}

/** Explicit, injected HTTP only. No configured service, token persistence, refresh, redirects or automatic retries. */
export function createAppendixHttpTransport(options:Options):AppendixSyncTransport&{engine:typeof APPENDIX_HTTP_ENGINE}{
  const endpoint=new URL(options.endpoint);
  if(endpoint.username||endpoint.password||endpoint.hash||endpoint.search||endpoint.protocol!=='https:'&&!(endpoint.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname)))throw new Error('Attachment storage requires a private HTTPS endpoint or an explicit loopback test.');
  const timeoutMs=options.timeoutMs??30_000;
  if(!Number.isInteger(timeoutMs)||timeoutMs<50||timeoutMs>120_000)throw new Error('The attachment request timeout is invalid.');
  async function request(body:Record<string,unknown>,settings:AppendixTransportOptions={},file?:Blob){
    const controller=new AbortController(),abort=()=>controller.abort(settings.signal?.reason);
    settings.signal?.addEventListener('abort',abort,{once:true});if(settings.signal?.aborted)abort();
    const timer=setTimeout(()=>controller.abort(new DOMException('Attachment request timed out.','TimeoutError')),timeoutMs);
    try{
      controller.signal.throwIfAborted();const token=await options.accessToken();controller.signal.throwIfAborted();
      if(!token||!/^\S{16,8192}$/.test(token))throw new AppendixHttpError(401);
      const headers:Record<string,string>={Authorization:`Bearer ${token}`,'Content-Type':file?.type??'application/json'};
      let payload:BodyInit;
      if(file){
        if(!file.size||file.size>RESEARCH_WORD_LIMITS.bytes||!['image/png','image/jpeg'].includes(file.type))throw new Error('Choose a checked PNG or JPEG within the image limit.');
        headers['X-Appendix-Reference']=JSON.stringify(body);payload=file;
      }else{const json=JSON.stringify(body);if(new TextEncoder().encode(json).length>JSON_REQUEST_BYTES)throw new AppendixHttpError(413);payload=json;}
      const response=await (options.fetch??globalThis.fetch)(endpoint.href,{method:'POST',headers,body:payload,signal:controller.signal,
        credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
      if(!response.ok){await response.body?.cancel();throw new AppendixHttpError(response.status);}
      const type=response.headers.get('content-type')?.split(';')[0].trim();
      if(body.operation==='download'){
        if(type!=='image/png'&&type!=='image/jpeg'){await response.body?.cancel();throw new Error('Attachment storage returned an unsupported file.');}
        return new Blob([await boundedBytes(response,RESEARCH_WORD_LIMITS.bytes)],{type});
      }
      if(type!=='application/json'){await response.body?.cancel();throw new Error('Attachment storage did not return a valid confirmation.');}
      const bytes=await boundedBytes(response,JSON_REPLY_BYTES);
      try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)) as unknown;}
      catch{throw new Error('Attachment storage returned an incomplete confirmation. Retry this same saved version.');}
    }catch(error){
      if(controller.signal.aborted)throw controller.signal.reason;
      if(error instanceof TypeError)throw new Error('The attachment connection was interrupted. Retry this same saved version; existing files are retained.');
      throw error;
    }finally{clearTimeout(timer);settings.signal?.removeEventListener('abort',abort);}
  }
  const scope=(value:RevisionScope)=>scopeSchema.parse(value);
  const ids=(inputId:string,manifestId:string)=>({inputId:hash.parse(inputId),manifestId:hash.parse(manifestId)});
  return {
    engine:APPENDIX_HTTP_ENGINE,
    reserve:(context,manifest,settings)=>request({operation:'reserve',scope:scope(context),manifest},settings),
    status:(context,inputId,manifestId,settings)=>request({operation:'status',scope:scope(context),...ids(inputId,manifestId)},settings),
    complete:(context,inputId,manifestId,settings)=>request({operation:'complete',scope:scope(context),...ids(inputId,manifestId)},settings),
    put:(context,inputId,manifestId,sha256,file,settings)=>request({operation:'put',scope:scope(context),...ids(inputId,manifestId),sha256:hash.parse(sha256)},settings,file),
    download:async(context,inputId,manifestId,sha256,settings)=>await request({operation:'download',scope:scope(context),...ids(inputId,manifestId),sha256:hash.parse(sha256)},settings) as Blob,
  };
}
