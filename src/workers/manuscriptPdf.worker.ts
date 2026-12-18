import tinos from '../lib/tinosFonts';
import { fitsOpeningPage, renderManuscriptPdf } from '../lib/manuscriptPdfRuntime';

self.onmessage = async event => {
  try {
    if(event.data.type==='opening'){
      // A preview must never switch the user's chosen export font.
      let fonts = event.data.fonts;
      if (!fonts) {
        const names=['normal','bold','italics','bolditalics'];
        fonts=Object.fromEntries(await Promise.all(tinos.map(async(url,i)=>{
          const response=await fetch(url);
          if(!response.ok) throw Error('The preview font could not be loaded.');
          return [names[i],new Uint8Array(await response.arrayBuffer())];
        })));
      }
      const fits=await fitsOpeningPage(event.data.paragraphs,fonts);
      self.postMessage({type:'opening',fits});
      return;
    }
    const result = await renderManuscriptPdf(event.data.model, event.data.fonts, message => self.postMessage({ type: 'progress', message }));
    self.postMessage({ type: 'complete', result });
  } catch (error) {
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : 'The PDF could not be prepared. Your saved manuscript is unchanged.' });
  }
};
