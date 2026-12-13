import {RESEARCH_IMAGE_LIMITS as limits} from './documentFilePolicy';

export type RasterDecoder=(bytes:Uint8Array,mimeType:string)=>Promise<{width:number;height:number;frames:number;previewDataUrl?:string}>;
type NativeDecoder={tracks:{ready:Promise<void>;selectedTrack:{frameCount:number}|null};decode(options:{frameIndex:number;completeFramesOnly:boolean}):Promise<{image:{displayWidth:number;displayHeight:number;close():void}}> ;close():void};
type NativeDecoderClass={new(options:{data:Uint8Array;type:string;preferAnimation:boolean}):NativeDecoder};
class RasterValidationError extends Error {}
const base64=(bytes:Uint8Array)=>{let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text);};

export function rasterBrowserSupport() {
  const decoder=typeof (globalThis as unknown as {ImageDecoder?:unknown}).ImageDecoder==='function';
  const canvas=typeof OffscreenCanvas==='function' && typeof OffscreenCanvas.prototype?.convertToBlob==='function';
  return {
    canValidate:decoder&&canvas,
    canCompact:decoder&&canvas&&typeof createImageBitmap==='function',
    message:decoder&&canvas?null:'This browser cannot safely check appendix images. You can continue writing, but attaching or exporting images needs a compatible browser on another device. Keep your originals.',
  };
}

export const decodeBrowserRaster:RasterDecoder=async(bytes,mimeType)=>{
  const Decoder=(globalThis as unknown as {ImageDecoder?:NativeDecoderClass}).ImageDecoder;
  if(!Decoder)throw new Error('This browser cannot safely check embedded images. Use a compatible browser on another device for image import or export. Your original file is unchanged.');
  let decoder:NativeDecoder|undefined,timer:ReturnType<typeof setTimeout>|undefined;
  try{
    decoder=new Decoder({data:new Uint8Array(bytes),type:mimeType,preferAnimation:true});const current=decoder;
    const decode=async()=>{
      await current.tracks.ready;const frames=current.tracks.selectedTrack?.frameCount;
      if(!frames)throw new RasterValidationError('The embedded figure has no complete image frame.');
      if(frames!==1)throw new RasterValidationError('Animated or multi-frame images need a different importer.');
      const result=await current.decode({frameIndex:0,completeFramesOnly:true});
      try{
        const width=result.image.displayWidth,height=result.image.displayHeight;
        const scale=Math.min(1,limits.previewEdge/Math.max(width,height),Math.sqrt(limits.previewPixels/(width*height)));
        let previewDataUrl:string|undefined;
        if(scale<1){
          const canvas=new OffscreenCanvas(Math.max(1,Math.floor(width*scale)),Math.max(1,Math.floor(height*scale))),context=canvas.getContext('2d');
          try{
            if(!context)throw new RasterValidationError('A bounded figure preview could not be created.');
            context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(result.image as unknown as VideoFrame,0,0,canvas.width,canvas.height);
            const preview=await canvas.convertToBlob({type:'image/jpeg',quality:0.82});
            if(preview.size>2_000_000||preview.type!=='image/jpeg')throw new RasterValidationError('The figure preview exceeds the safe display limit.');
            previewDataUrl=`data:image/jpeg;base64,${base64(new Uint8Array(await preview.arrayBuffer()))}`;
          }finally{canvas.width=1;canvas.height=1;}
        }
        return {width,height,frames,...(previewDataUrl?{previewDataUrl}:{})};
      }finally{result.image.close();}
    };
    return await Promise.race([decode(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new RasterValidationError('The figure could not be decoded within the preview time limit.')),5000);})]);
  }catch(error){if(error instanceof RasterValidationError)throw error;throw new Error('The embedded figure is damaged or cannot be decoded. The original is unchanged.');}
  finally{if(timer)clearTimeout(timer);decoder?.close();}
};
