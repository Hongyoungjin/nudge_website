// Static gzip files work with Pages without custom server headers.
export async function loadAsset(url, type='json') {
  if(typeof DecompressionStream!=='undefined') {
    try {
      const response=await fetch(`${url}.gz`);
      if(response.ok) return await new Response(response.body.pipeThrough(new DecompressionStream('gzip')))[type]();
    } catch { /* Older browsers and incomplete deployments can use the original. */ }
  }
  const response=await fetch(url);
  if(!response.ok)throw new Error(`Could not load ${url}`);
  return response[type]();
}
