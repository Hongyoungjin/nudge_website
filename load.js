const pendingScripts=new Map();
globalThis.nudgeAssets??=Object.create(null);
// Keep updated submission results in sync with the versioned application bundle.
const assetURL=(url,suffix='')=>`${url}${suffix}${url==='data/results.json'?'?v=20261220b':''}`;

// Anonymous GitHub gives the page an opaque origin: classic scripts work,
// but module imports and fetch require CORS headers that the host omits.
function loadScriptAsset(url){
  if(!pendingScripts.has(url))pendingScripts.set(url,new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=assetURL(url,'.js');
    script.onload=()=>{
      script.remove();const encoded=globalThis.nudgeAssets[url];delete globalThis.nudgeAssets[url];
      if(typeof encoded!=='string'){reject(new Error(`Invalid asset: ${url}`));return;}
      resolve(encoded);
    };
    script.onerror=()=>{script.remove();reject(new Error(`Could not load ${url}`));};
    document.head.append(script);
  }).finally(()=>pendingScripts.delete(url)));
  return pendingScripts.get(url);
}

// Static gzip files work with Pages without custom server headers.
export async function loadAsset(url, type='json') {
  if(globalThis.origin==='null'){
    if(typeof DecompressionStream==='undefined')throw new Error('This browser needs an update to open the interactive replay.');
    const encoded=await loadScriptAsset(url);
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')))[type]();
  }
  if(typeof DecompressionStream!=='undefined') {
    try {
      const response=await fetch(assetURL(url,'.gz'));
      if(response.ok) return await new Response(response.body.pipeThrough(new DecompressionStream('gzip')))[type]();
    } catch { /* Older browsers and incomplete deployments can use the original. */ }
  }
  const response=await fetch(assetURL(url));
  if(!response.ok)throw new Error(`Could not load ${url}`);
  return response[type]();
}
