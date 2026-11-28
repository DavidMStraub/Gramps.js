import {readdirSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
import resolve from '@rollup/plugin-node-resolve'

const TRANSLATIONS_ID = 'virtual:translations'
const TRANSLATIONS_DIR = 'translations'

// `import translations from 'virtual:translations'` gives
// {<lang>: {<string>: <translation>}} from translations/<lang>.json
function translations() {
  return {
    name: 'translations',
    resolveId(id) {
      return id === TRANSLATIONS_ID ? `\0${TRANSLATIONS_ID}` : null
    },
    load(id) {
      if (id !== `\0${TRANSLATIONS_ID}`) {
        return null
      }
      const all = {}
      readdirSync(TRANSLATIONS_DIR)
        .filter(file => file.endsWith('.json'))
        .forEach(file => {
          const path = join(TRANSLATIONS_DIR, file)
          this.addWatchFile(path)
          all[file.slice(0, -'.json'.length)] = JSON.parse(
            readFileSync(path, 'utf8')
          )
        })
      return `export default ${JSON.stringify(all)}`
    },
  }
}

// One self-contained ES module, Lit included
export default {
  input: 'src/plugin.js',
  output: {
    file: 'dist/plugin.js',
    format: 'es',
    inlineDynamicImports: true,
  },
  plugins: [translations(), resolve({exportConditions: ['browser']})],
}
