// Rebuild with "node assets/pack-hardware.mjs" after changing the source model.
import { readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const data = await readFile(new URL('./fortune-box.glb', import.meta.url))
const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
const chunks = []
for (const name of ['metal', 'metal_fastener']) {
  const part = scene.children.find(child => child.material?.name === name)
  // The fasteners use each vertex exactly once. Store them in draw order.
  const source = part.geometry
  const geometry = new Set(source.index.array).size === source.index.count ? source.toNonIndexed() : source
  const positions = geometry.getAttribute('position')
  const indices = geometry.index?.array ?? new Uint16Array()
  if (!(indices instanceof Uint16Array) || indices.length % 2) throw Error('Expected aligned 16-bit indices')
  // Keep original vertex splits for the sharp edges. Omit textures and normals.
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i)
    positions.setY(i, y < .2 ? y*.46 : .4+(y-.4)*.65)
  }
  const header = new Uint32Array([positions.array.length, indices.length])
  for (const a of [header, new Float32Array(part.position.toArray()), positions.array, indices]) {
    chunks.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength))
  }
}
await writeFile(new URL('../src/hardware.bin', import.meta.url), gzipSync(Buffer.concat(chunks), {level:9}))
