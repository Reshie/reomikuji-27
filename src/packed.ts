import { gunzipSync } from 'three/addons/libs/fflate.module.js'

// The .bin files include their own gzip layer, independent of HTTP compression.
export async function loadPacked(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Asset ${url}: HTTP ${response.status}`)
  if (response.body && typeof DecompressionStream !== 'undefined') {
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
    return new Response(stream).arrayBuffer()
  }
  return gunzipSync(new Uint8Array(await response.arrayBuffer())).buffer
}
