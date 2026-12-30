import { defineConfig, type Plugin } from 'vite'

/** A single character beyond Latin-1, an arrow or a curly quote, has the browser keep the whole script with two bytes a character. */
const oneByte: Plugin = {
  name: 'one-byte',
  enforce: 'post',
  generateBundle(_, bundle) {
    for (const file of Object.values(bundle)) {
      if (file.type === 'chunk') file.code = file.code.replace(/[^\0-\xff]/g, (wide) => `\\u${wide.charCodeAt(0).toString(16).padStart(4, '0')}`)
    }
  },
}

export default defineConfig({
  base: './',
  plugins: [oneByte],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1600,
  },
})
