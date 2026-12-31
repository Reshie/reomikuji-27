import { defineConfig } from 'vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { gzipSync } from 'node:zlib'

// Rapier compat embeds the full Wasm as base64. Keep its JS bindings and
// load the same bytes as an independently cacheable asset in production.
function packRapier() {
  return {
    name: 'pack-rapier',
    apply: 'build',
    transform(code, id) {
      if (!id.endsWith('/@dimforge/rapier3d-compat/rapier.mjs')) return
      const match = /[\w$]+\.toByteArray\("(AGFzbQ[A-Za-z0-9+/=]+)"\)\.buffer/.exec(code)
      if (!match) this.error('Rapier initializer changed. Check the Wasm packaging step.')
      const wasm = Buffer.from(match[1], 'base64')
      const ref = this.emitFile({type:'asset', name:'rapier.bin', source:gzipSync(wasm, {level:9})})
      const input = `{module_or_path:loadPacked(import.meta.ROLLUP_FILE_URL_${ref})}`
      return `import { loadPacked } from '/src/packed.ts'\n` + code.replace(match[0], input)
    },
    transformIndexHtml(_, {bundle}) {
      // Start both compressed downloads while the browser parses the modules.
      return Object.keys(bundle).filter(name => name.endsWith('.bin')).map(name => ({
          tag:'link', attrs:{rel:'preload', as:'fetch', media:'(pointer: coarse)', crossorigin:'anonymous', href:'./'+name},
      }))
    },
  }
}

export default defineConfig(({mode}) => ({
  base: '/reomikuji-27/',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core'
          if (id.endsWith('/three/build/three.module.js')) return 'three-webgl'
          if (id.includes('/@dimforge/rapier3d-compat/')) return 'physics'
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
        },
      },
    },
  },
  plugins: [packRapier(), mode === 'mobile' && basicSsl()],
}))
