// Adds a built plugin to a mirror directory, the layout the app loads from:
//
//   <mirror>/<owner>/<repo>/<sha>/plugin.js
//   <mirror>/<owner>/<repo>/<sha>/manifest.json
//   <mirror>/index.json
//
// Usage: node publish.mjs <mirror dir> <plugin dir> <owner/repo> [<sha>]
//
// <sha> is the commit the plugin was built from. Without it, a hash of the
// plugin's files stands in, for testing a local mirror.
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {init, parse} from 'es-module-lexer'

const KEY_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/
const RESERVED_KEYS = ['grampsjs', 'md', 'mwc', 'wa']
const ID_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const SHA_PATTERN = /^[0-9a-f]{40}$/

function fail(message) {
  console.error(`Error: ${message}`)
  process.exit(1)
}

function checkManifest(manifest) {
  const {key} = manifest
  if (
    typeof key !== 'string' ||
    key.length > 32 ||
    !KEY_PATTERN.test(key) ||
    RESERVED_KEYS.includes(key)
  ) {
    fail(`invalid key in manifest.json: ${key}`)
  }
  ;['name', 'description', 'version'].forEach(field => {
    if (typeof manifest[field] !== 'string' || !manifest[field]) {
      fail(`manifest.json has no ${field}`)
    }
  })
  if (!Number.isInteger(manifest.pluginApi)) {
    fail('manifest.json has no pluginApi')
  }
}

const [mirrorDir, pluginDir, id, shaArg] = process.argv.slice(2)
if (!mirrorDir || !pluginDir || !id) {
  fail('usage: node publish.mjs <mirror dir> <plugin dir> <owner/repo> [<sha>]')
}
if (!ID_PATTERN.test(id)) {
  fail(`invalid plugin ID: ${id}`)
}

const code = readFileSync(join(pluginDir, 'dist', 'plugin.js'))
const manifestText = readFileSync(join(pluginDir, 'manifest.json'), 'utf8')
const manifest = JSON.parse(manifestText)
checkManifest(manifest)

// Only plugin.js is hash-checked, so it must not load anything else
await init
const [imports] = parse(code.toString('utf8'))
if (imports.length > 0) {
  fail('dist/plugin.js must not contain import statements or import()')
}

const sha =
  shaArg ?? createHash('sha1').update(code).update(manifestText).digest('hex')
if (!SHA_PATTERN.test(sha)) {
  fail(`invalid commit SHA: ${sha}`)
}

const indexPath = join(mirrorDir, 'index.json')
const index = existsSync(indexPath)
  ? JSON.parse(readFileSync(indexPath, 'utf8'))
  : {plugins: []}

const conflict = index.plugins.find(
  plugin => plugin.key === manifest.key && plugin.id !== id
)
if (conflict) {
  fail(`the key "${manifest.key}" is already used by ${conflict.id}`)
}

// Published versions are never changed, since trees pin them
const dir = join(mirrorDir, ...id.split('/'), sha)
const files = {'plugin.js': code, 'manifest.json': Buffer.from(manifestText)}
if (existsSync(dir)) {
  Object.entries(files).forEach(([name, content]) => {
    if (!readFileSync(join(dir, name)).equals(content)) {
      fail(`${id} at ${sha} is already published with other content`)
    }
  })
} else {
  mkdirSync(dir, {recursive: true})
  Object.entries(files).forEach(([name, content]) => {
    writeFileSync(join(dir, name), content)
  })
}

const sha256 = createHash('sha256').update(code).digest('hex')
const {key, name, description, version, pluginApi} = manifest
index.plugins = [
  ...index.plugins.filter(plugin => plugin.id !== id),
  {id, sha, sha256, key, name, description, version, pluginApi},
].sort((a, b) => a.id.localeCompare(b.id))
writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`)

console.log(`Published ${id} at ${sha}`)
console.log(JSON.stringify({id, sha, sha256}))
