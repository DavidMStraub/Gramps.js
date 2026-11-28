// Builds a plugin mirror: the static site Gramps Web loads plugins from.
//
//   <mirror>/<owner>/<repo>/<sha>/plugin.js
//   <mirror>/<owner>/<repo>/<sha>/manifest.json
//   <mirror>/index.json
//
// Published versions are never changed or removed, since trees pin them.
// index.json lists the version of each plugin the listing names.
//
// Nothing here runs plugin code: built plugins are only read and parsed.
import {createHash} from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import {join} from 'node:path'
import {init, parse} from 'es-module-lexer'

const KEY_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/
const RESERVED_KEYS = ['grampsjs', 'md', 'mwc', 'wa']
// <owner>/<repo> as on GitHub: the owner is letters, digits and hyphens,
// and the repo cannot be . or .., so an ID is always two path segments
export const ID_PATTERN =
  /^[A-Za-z0-9][A-Za-z0-9-]*\/(?!\.\.?$)[A-Za-z0-9_.-]+$/
export const SHA_PATTERN = /^[0-9a-f]{40}$/
const REF_PATTERN = /^[A-Za-z0-9._/-]+$/
const API_PATTERN = /^\d+\.\d+$/
const MAX_CODE_BYTES = 5 * 1024 * 1024

export function checkManifest(manifest) {
  const {key} = manifest ?? {}
  if (
    typeof key !== 'string' ||
    key.length > 32 ||
    !KEY_PATTERN.test(key) ||
    RESERVED_KEYS.includes(key)
  ) {
    throw new Error(`invalid key in manifest.json: ${key}`)
  }
  ;['name', 'description', 'version'].forEach(field => {
    if (typeof manifest[field] !== 'string' || !manifest[field]) {
      throw new Error(`manifest.json has no ${field}`)
    }
  })
  if (
    typeof manifest.pluginApi !== 'string' ||
    !API_PATTERN.test(manifest.pluginApi)
  ) {
    throw new Error(
      'manifest.json needs pluginApi as "<major>.<minor>", e.g. "1.0"'
    )
  }
}

export function readIndex(mirrorDir) {
  const path = join(mirrorDir, 'index.json')
  return existsSync(path)
    ? JSON.parse(readFileSync(path, 'utf8'))
    : {plugins: []}
}

function writeIndex(mirrorDir, index) {
  index.plugins.sort((a, b) => a.id.localeCompare(b.id))
  writeFileSync(
    join(mirrorDir, 'index.json'),
    `${JSON.stringify(index, null, 2)}\n`
  )
}

// Adds the built plugin at `codePath` and `manifestPath` as version `sha`
// of `id`, and lists it in index.json. Throws if anything is wrong.
export async function publishPlugin({
  mirrorDir,
  codePath,
  manifestPath,
  id,
  sha,
}) {
  if (!ID_PATTERN.test(id ?? '')) {
    throw new Error(`invalid plugin ID: ${id}`)
  }
  if (!SHA_PATTERN.test(sha ?? '')) {
    throw new Error(`${id}: invalid commit SHA: ${sha}`)
  }
  if (statSync(codePath).size > MAX_CODE_BYTES) {
    throw new Error(`${id}: plugin.js is larger than 5 MB`)
  }
  const code = readFileSync(codePath)
  const manifestText = readFileSync(manifestPath, 'utf8')
  const manifest = JSON.parse(manifestText)
  checkManifest(manifest)

  // Only plugin.js is hash-checked, so it must not load anything else
  await init
  const [imports] = parse(code.toString('utf8'))
  if (imports.length > 0) {
    throw new Error(
      `${id}: plugin.js must not contain import statements or import()`
    )
  }

  const index = readIndex(mirrorDir)
  const conflict = index.plugins.find(
    plugin => plugin.key === manifest.key && plugin.id !== id
  )
  if (conflict) {
    throw new Error(
      `${id}: the key "${manifest.key}" is already used by ${conflict.id}`
    )
  }

  const dir = join(mirrorDir, ...id.split('/'), sha)
  const files = {'plugin.js': code, 'manifest.json': Buffer.from(manifestText)}
  if (existsSync(dir)) {
    Object.entries(files).forEach(([name, content]) => {
      if (!readFileSync(join(dir, name)).equals(content)) {
        throw new Error(`${id} at ${sha} is already published differently`)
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
  ]
  writeIndex(mirrorDir, index)
  return {id, sha, sha256}
}

// Lists in index.json only the plugins in `ids`; their files stay
export function pruneIndex(mirrorDir, ids) {
  const index = readIndex(mirrorDir)
  index.plugins = index.plugins.filter(plugin => ids.includes(plugin.id))
  writeIndex(mirrorDir, index)
}

// Turns the listing, {plugins: [{repo, sha} | {repo, ref}]}, into the build
// matrix, {include: [{index, repo, sha}]}. A ref is resolved to its commit
// with `resolveRef(repo, ref)`, and only where `allowRefs` is set.
export async function planBuilds(listing, {allowRefs = false, resolveRef}) {
  const plugins = listing?.plugins
  if (!Array.isArray(plugins)) {
    throw new Error('the listing has no list of plugins')
  }
  const include = []
  for (const [index, plugin] of plugins.entries()) {
    const {repo, sha, ref} = plugin ?? {}
    if (!ID_PATTERN.test(repo ?? '')) {
      throw new Error(`invalid repo: ${repo}`)
    }
    if (include.some(item => item.repo === repo)) {
      throw new Error(`${repo} is listed twice`)
    }
    let commit
    if (sha !== undefined) {
      if (!SHA_PATTERN.test(sha)) {
        throw new Error(`${repo}: invalid commit SHA: ${sha}`)
      }
      commit = sha
    } else if (ref !== undefined) {
      if (!allowRefs) {
        throw new Error(`${repo}: this mirror lists commit SHAs only`)
      }
      if (!REF_PATTERN.test(ref) || ref.startsWith('-')) {
        throw new Error(`${repo}: invalid ref: ${ref}`)
      }
      // eslint-disable-next-line no-await-in-loop
      commit = await resolveRef(repo, ref)
      if (!SHA_PATTERN.test(commit ?? '')) {
        throw new Error(`${repo}: could not resolve ${ref}`)
      }
    } else {
      throw new Error(`${repo}: needs a sha or a ref`)
    }
    include.push({index, repo, sha: commit})
  }
  return {include}
}

// Publishes the plugins the build jobs produced, each in
// <artifacts>/plugin-<index>/{plugin.js,manifest.json}. A plugin that failed
// to build or does not pass the checks is left out, keeping its earlier
// version. Returns the errors.
export async function publishAll({mirrorDir, artifactsDir, matrix}) {
  mkdirSync(mirrorDir, {recursive: true})
  // first, so that a key a removed plugin used is free again
  pruneIndex(
    mirrorDir,
    matrix.include.map(({repo}) => repo)
  )
  const errors = []
  for (const {index, repo, sha} of matrix.include) {
    const dir = join(artifactsDir, `plugin-${index}`)
    try {
      if (!existsSync(join(dir, 'plugin.js'))) {
        throw new Error(`${repo}: no build`)
      }
      // eslint-disable-next-line no-await-in-loop
      await publishPlugin({
        mirrorDir,
        codePath: join(dir, 'plugin.js'),
        manifestPath: join(dir, 'manifest.json'),
        id: repo,
        sha,
      })
    } catch (error) {
      errors.push(error.message)
    }
  }
  return errors
}
