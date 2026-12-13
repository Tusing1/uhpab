import React,{useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Download,ImagePlus,Paperclip,RotateCcw,Unlink,X} from 'lucide-react';
import {parseAppendixImages,prepareAppendixImage,storeAppendixAsset,loadAppendixAsset,APPENDIX_IMAGE_BYTES,type AppendixImageRef,type AppendixAsset,type AppendixContext} from '@/lib/appendixAssets';
import {rasterBrowserSupport} from '@/lib/researchRaster';
import './appendix-attachments.css';

type Props={context:AppendixContext;appendixKey:string;images:unknown;onChange:(images:AppendixImageRef[])=>void;disabled?:boolean;onBusy?:(busy:boolean)=>void};
const size=(bytes:number)=>bytes>=1_000_000?`${(bytes/1_000_000).toFixed(2)} MB`:`${Math.ceil(bytes/1000)} KB`;
function ImagePreview({asset,caption}:{asset?:AppendixAsset;caption:string}){
  const [url,setUrl]=useState('');
  useEffect(()=>{if(!asset){setUrl('');return;}const next=URL.createObjectURL(asset.preview);setUrl(next);return()=>URL.revokeObjectURL(next);},[asset]);
  return url?<img src={url} alt={caption||'Attached appendix image'}/>:<span className="appendix-missing"><Paperclip size={20}/>Not on this device</span>;
}
export function AppendixAttachments({context,appendixKey,images,onChange,disabled=false,onBusy}:Props){
  const browserSupport=rasterBrowserSupport();
  const [assets,setAssets]=useState<Record<string,AppendixAsset>>({}),[error,setError]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0);
  const [processing,setProcessing]=useState<'original'|'compact'>('original'),[undo,setUndo]=useState<{image:AppendixImageRef;index:number}|null>(null);
  const input=useRef<HTMLInputElement>(null),restore=useRef<AppendixImageRef|null>(null),request=useRef(0);
  let refs:AppendixImageRef[]=[],parseError='';try{refs=parseAppendixImages(images);}catch(cause){parseError=cause instanceof Error?cause.message:'The image list could not be read.';}
  const scope=`${context.ownerId}:${context.projectId}:${appendixKey}`,assetKeys=refs.map(ref=>ref.assetId).join('|'),shown=refs.filter(ref=>ref.appendixKey===appendixKey),bytes=refs.reduce((sum,ref)=>sum+ref.byteLength,0);
  const latest=useRef({refs,onChange,context,appendixKey});latest.current={refs,onChange,context,appendixKey};
  useEffect(()=>{let active=true;setAssets({});setError('');
    void Promise.all(latest.current.refs.map(async ref=>({ref,asset:await loadAppendixAsset(context,ref)}))).then(records=>{if(active)setAssets(Object.fromEntries(records.filter(record=>record.asset).map(record=>[record.ref.assetId,record.asset!])));}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Local image storage is unavailable.');});
    return()=>{active=false;};
  },[scope,assetKeys]);
  useEffect(()=>()=>{request.current++;onBusy?.(false);},[scope,onBusy]);
  function commit(next:AppendixImageRef[]){try{onChange(parseAppendixImages(next));setError('');}catch(cause){setError(cause instanceof Error?cause.message:'The image list could not be changed.');}}
  async function upload(files:File[]){
    if(busy||disabled||!files.length||parseError)return;
    if(!browserSupport.canValidate){setError(browserSupport.message||'Image checking is not available in this browser.');return;}
    const token=++request.current,snapshot=latest.current,restoreRef=restore.current;restore.current=null;
    setBusy(true);onBusy?.(true);setError('');setProgress(0);
    try{
      let next=snapshot.refs.slice();const preparedAssets:Record<string,AppendixAsset>={};
      for(let index=0;index<files.length;index++){
        setStatus(`Checking image ${index+1} of ${files.length}...`);
        const prepared=await prepareAppendixImage(files[index],snapshot.context,snapshot.appendixKey,restoreRef?.processing||(browserSupport.canCompact?processing:'original'));
        if(token!==request.current)return;
        if(restoreRef){if(prepared.reference.assetId!==restoreRef.assetId)throw new Error('This is not the same image copy. Select the original used for this attachment, or detach and attach a replacement.');}
        else{
          if(next.some(ref=>ref.appendixKey===snapshot.appendixKey&&ref.assetId===prepared.reference.assetId))throw new Error('This image is already attached to this appendix.');
          prepared.reference.caption=`Image ${next.filter(ref=>ref.appendixKey===snapshot.appendixKey).length+1}`;next=parseAppendixImages([...next,prepared.reference]);
        }
        await storeAppendixAsset(prepared.asset);if(token!==request.current)return;
        preparedAssets[prepared.asset.id]=prepared.asset;setProgress((index+1)/files.length);
      }
      setAssets(previous=>({...previous,...preparedAssets}));if(!restoreRef)snapshot.onChange(next);
      setStatus(restoreRef?'Image restored on this device.':`${files.length===1?'Image attached':'Images attached'} on this device. Save the project to keep captions and order.`);
    }catch(cause){if(token===request.current){setError(cause instanceof Error?cause.message:'The image could not be attached.');setStatus('The previous attachment list is unchanged.');}}
    finally{if(token===request.current){setBusy(false);onBusy?.(false);}if(input.current)input.current.value='';}
  }
  function move(ref:AppendixImageRef,direction:number){const position=shown.findIndex(item=>item.id===ref.id),other=shown[position+direction];if(!other)return;const next=refs.slice(),from=next.findIndex(item=>item.id===ref.id),to=next.findIndex(item=>item.id===other.id);[next[from],next[to]]=[next[to],next[from]];commit(next);}
  function original(asset:AppendixAsset){const url=URL.createObjectURL(asset.original),link=document.createElement('a');link.href=url;link.download=asset.fileName;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);setStatus('Original image download requested.');}
  return <section className="appendix-upload" aria-label="Appendix images" aria-busy={busy}>
    <header><div><h3>Appendix images</h3><p className="appendix-location">Saved on this device only</p></div><span>{refs.length}/30 images | {size(bytes)}/9 MB</span></header>
    <p className="appendix-storage-note">Project saves keep captions and order, not image files. Keep the originals; another device will need them reattached before export.</p>
    {browserSupport.message&&<p role="status" className="appendix-error">{browserSupport.message}</p>}
    <div className="appendix-upload-toolbar">
      <button type="button" disabled={disabled||busy||!!parseError||!browserSupport.canValidate} onClick={()=>{restore.current=null;if(input.current)input.current.multiple=true;input.current?.click();}}><ImagePlus size={17}/>Attach images</button>
      <label>Image quality<select value={browserSupport.canCompact?processing:'original'} disabled={disabled||busy||!browserSupport.canValidate} onChange={event=>setProcessing(event.target.value as 'original'|'compact')}><option value="original">Original file</option><option value="compact" disabled={!browserSupport.canCompact}>Smaller copy</option></select></label>
      <input ref={input} type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" aria-label="Choose appendix images" hidden onChange={event=>void upload(Array.from(event.target.files||[]))}/>
    </div>
    {busy&&<div className="appendix-upload-progress"><progress max={1} value={progress} aria-label="Attaching appendix images"/><button type="button" onClick={()=>{request.current++;setBusy(false);onBusy?.(false);setStatus('Attachment cancelled. The previous list is unchanged.');}}><X size={16}/>Cancel</button></div>}
    {status&&<p role="status" className="appendix-status">{status}</p>}{(error||parseError)&&<p role="alert" className="appendix-error">{error||parseError}</p>}
    {!shown.length&&!parseError&&<p className="appendix-empty">No images attached to this appendix.</p>}
    <ol className="appendix-image-list">{shown.map((ref,index)=>{
      const asset=assets[ref.assetId];return <li key={ref.id}>
        <div className="appendix-thumbnail"><ImagePreview asset={asset} caption={ref.caption}/></div>
        <div className="appendix-image-details"><label htmlFor={`caption-${ref.id}`}>Caption<input id={`caption-${ref.id}`} value={ref.caption} maxLength={200} disabled={disabled||busy} onChange={event=>commit(refs.map(item=>item.id===ref.id?{...item,caption:event.target.value}:item))}/></label>
          <p>{ref.width} x {ref.height} | {size(ref.byteLength)} | {ref.processing==='compact'?'Smaller copy':'Original quality'}</p><p className={asset?'appendix-available':'appendix-unavailable'}>{asset?'Available on this device':'Missing on this device'}</p>
        </div>
        <div className="appendix-row-actions"><button type="button" title="Move image up" aria-label={`Move image ${index+1} up`} disabled={disabled||busy||index===0} onClick={()=>move(ref,-1)}><ArrowUp size={17}/></button><button type="button" title="Move image down" aria-label={`Move image ${index+1} down`} disabled={disabled||busy||index===shown.length-1} onClick={()=>move(ref,1)}><ArrowDown size={17}/></button>
          {asset?<button type="button" title="Download original image" aria-label={`Download original image ${index+1}`} disabled={disabled||busy} onClick={()=>original(asset)}><Download size={17}/></button>:<button type="button" title="Reattach original image" aria-label={`Reattach image ${index+1}`} disabled={disabled||busy||!browserSupport.canValidate} onClick={()=>{restore.current=ref;if(input.current)input.current.multiple=false;input.current?.click();}}><Paperclip size={17}/></button>}
          <button type="button" title="Detach image; original stays on this device" aria-label={`Detach image ${index+1}`} disabled={disabled||busy} onClick={()=>{setUndo({image:ref,index:refs.findIndex(item=>item.id===ref.id)});commit(refs.filter(item=>item.id!==ref.id));setStatus('Image detached from this appendix. Its original is still on this device.');}}><Unlink size={17}/></button>
        </div>
      </li>;
    })}</ol>
    {undo&&<button className="appendix-undo" type="button" disabled={disabled||busy} onClick={()=>{const next=refs.slice();next.splice(Math.min(undo.index,next.length),0,undo.image);commit(next);setUndo(null);setStatus('Image restored to the appendix.');}}><RotateCcw size={16}/>Undo detach</button>}
    {bytes>APPENDIX_IMAGE_BYTES*0.85&&<p className="appendix-storage-note">The image budget is nearly full. Smaller copies leave more room for your report text.</p>}
  </section>;
}
