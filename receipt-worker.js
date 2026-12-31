// One short-lived worker per scan. The camera and the photo stay on the device.
self.onmessage=async({data})=>{
  try{
    if(data.image){
      if(!self.jsQR)importScripts('./qr-reader.js');
      const {data:rgba,width,height}=data.image;
      const hit=self.jsQR(rgba,width,height,{inversionAttempts:'dontInvert'});
      self.postMessage({code:hit?.data||''});
    }else if(data.photo){
      self.postMessage({text:await readPhoto(data.photo)});
    }
  }catch{
    self.postMessage({failed:true});
  }
};

// Tesseract.js-core 7.0.0 / tessdata (Apache 2.0). Download only when
// requested. Check the pinned digest even for cached files before running.
// No image, recognized text, or user-specific data is sent to the CDN.
const engine='https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0/tesseract-core-lstm.';
const trained=lang=>'https://cdn.jsdelivr.net/npm/@tesseract.js-data/'+lang+'@1.0.0/4.0.0_best_int/'+lang+'.traineddata.gz';
async function resource(url,digest){
  let cache;
  try{cache=await caches.open('mk-ocr-'+self.location.pathname+'-1')}catch{}
  const saved=await cache?.match(url).catch(()=>null);
  const download=async()=>{
    const response=await fetch(url,{credentials:'omit',cache:'no-cache',referrerPolicy:'no-referrer',redirect:'error'});
    if(!response.ok)throw Error();
    return response.arrayBuffer();
  };
  const valid=async bytes=>{
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')===digest;
  };
  if(saved){
    const bytes=await saved.arrayBuffer();
    if(await valid(bytes))return bytes;
  }
  const bytes=await download();
  if(!await valid(bytes))throw Error();
  await cache?.put(url,new Response(bytes)).catch(()=>{});
  return bytes;
}
async function readPhoto(photo){
  const [js,wasm,lat,cyr]=await Promise.all([
    resource(engine+'js','6510efc4e8b45c5465df30679b9911ffe0071cd2ee982fa064e6f5136ef2de85'),
    resource(engine+'wasm','66b17df6e20c5329a17ffa9c202a47eaa3e32500b253d4c7f38e7f2bc01457c3'),
    resource(trained('srp_latn'),'db283bbbb4802a2f9c271bf00c15eec71c8a8cf045297f5b172a8dfcd3fbedd9'),
    resource(trained('srp'),'4a864eba46de4a7c264fc3c34b63db6889218eb51eefc5d38c5eaac548d58c96')
  ]);
  const url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}));
  try{importScripts(url)}finally{URL.revokeObjectURL(url)}
  const mod=await self.TesseractCore({wasmBinary:new Uint8Array(wasm),print:()=>{},printErr:()=>{}});
  for(const [lang,data] of [['srp_latn',lat],['srp',cyr]]){
    const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
    mod.FS.writeFile('/'+lang+'.traineddata',new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  const api=new mod.TessBaseAPI();
  try{
    if(api.Init(null,'srp_latn+srp',1)!==0)throw Error();
    api.SetPageSegMode(6);
    mod.FS.writeFile('/input',new Uint8Array(photo));
    if(api.SetImageFile(1,0)===1)throw Error();
    return api.GetUTF8Text();
  }finally{api.End()}
}
