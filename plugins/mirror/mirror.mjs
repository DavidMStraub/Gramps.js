// Builds a plugin mirror: the static site Gramps Web loads plugins from.
//
//   <mirror>/<owner>/<repo>/<sha>/plugin.js
//   <mirror>/<owner>/<repo>/<sha>/manifest.json
//   <mirror>/index.json
//
// The listing names repositories; each of their GitHub releases is built
// and published as a version. Published versions are never changed or
// removed, since trees pin them. A plugin's key and its repository's GitHub
// ID are fixed by its first release, and a release tag's commit once it is
// published.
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
const TAG_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/
const API_PATTERN = /^\d+\.\d+$/
const MAX_CODE_BYTES = 5 * 1024 * 1024
const MAX_NOTES_LENGTH = 20000

// Only a repository's newest releases are considered, and only so many
// builds run at once; the rest follow in later runs
export const RELEASES_PER_REPO = 10
export const MAX_BUILDS = 20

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

// Checks a built plugin and returns its code and manifest. Used both by the
// mirror and by plugins' own CI.
export async function checkPlugin({codePath, manifestPath}) {
  if (!existsSync(codePath)) {
    throw new Error('there is no dist/plugin.js')
  }
  if (statSync(codePath).size > MAX_CODE_BYTES) {
    throw new Error('plugin.js is larger than 5 MB')
  }
  const code = readFileSync(codePath)
  const manifestText = readFileSync(manifestPath, 'utf8')
  const manifest = JSON.parse(manifestText)
  checkManifest(manifest)
  // Only plugin.js is hash-checked, so it must not load anything else
  await init
  const [imports] = parse(code.toString('utf8'))
  if (imports.length > 0) {
    throw new Error('plugin.js must not contain import statements or import()')
  }
  return {code, manifestText, manifest}
}

// Whether a release tag names the manifest's version, as "1.2.0" or "v1.2.0"
export function tagMatchesVersion(tag, version) {
  return tag === version || tag === `v${version}`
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

// Reads the listing, {plugins: [{repo}]}, and returns the repositories
export function readListing(listing) {
  const plugins = listing?.plugins
  if (!Array.isArray(plugins)) {
    throw new Error('the listing has no list of plugins')
  }
  const repos = []
  plugins.forEach(plugin => {
    const repo = typeof plugin === 'string' ? plugin : plugin?.repo
    if (!ID_PATTERN.test(repo ?? '')) {
      throw new Error(`invalid repo in the listing: ${repo}`)
    }
    if (repos.some(r => r.toLowerCase() === repo.toLowerCase())) {
      throw new Error(`${repo} is listed twice`)
    }
    repos.push(repo)
  })
  return repos
}

// Finds the releases to build: those of the listed repositories that the
// index does not have yet. `github` answers
//   repo(repo)         -> {id, full_name}
//   releases(repo)     -> [{tag_name, draft, prerelease, body, published_at}]
//   commit(repo, tag)  -> the commit SHA the tag points to
// Returns {builds: [{repo, repoId, tag, sha, notes, date}], errors}; a
// repository with a problem is skipped and reported. With `requireRelease`,
// as for a pull request adding a plugin, a listed repository without any
// version to publish is reported too.
export async function planReleases(
  listing,
  index,
  {
    github,
    allowPrereleases = false,
    maxBuilds = MAX_BUILDS,
    requireRelease = false,
  }
) {
  const repos = readListing(listing)
  const builds = []
  const errors = []
  for (const repo of repos) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const info = await github.repo(repo)
      if (info.full_name.toLowerCase() !== repo.toLowerCase()) {
        throw new Error(
          `is now ${info.full_name}; list it under its new name to publish it again`
        )
      }
      const known = index.plugins.find(plugin => plugin.id === repo)
      if (known?.repoId !== undefined && known.repoId !== info.id) {
        throw new Error(
          'is a different repository than the one first published under this name'
        )
      }
      // eslint-disable-next-line no-await-in-loop
      const releases = (await github.releases(repo))
        .filter(release => !release.draft)
        .filter(release => allowPrereleases || !release.prerelease)
        .sort((a, b) => b.published_at.localeCompare(a.published_at))
        .slice(0, RELEASES_PER_REPO)
        .reverse()
      for (const release of releases) {
        const tag = release.tag_name
        // a release that failed is not tried again
        const done =
          known?.versions?.some(v => v.tag === tag) ||
          known?.rejected?.some(r => r.tag === tag)
        if (!done && builds.length < maxBuilds) {
          if (!TAG_PATTERN.test(tag)) {
            throw new Error(`has a release with an invalid tag: ${tag}`)
          }
          // eslint-disable-next-line no-await-in-loop
          const sha = await github.commit(repo, tag)
          if (!SHA_PATTERN.test(sha ?? '')) {
            throw new Error(`could not resolve the tag ${tag}`)
          }
          builds.push({
            repo,
            repoId: info.id,
            tag,
            sha,
            notes: (release.body ?? '').slice(0, MAX_NOTES_LENGTH),
            date: release.published_at,
          })
        }
      }
      if (
        requireRelease &&
        !known?.versions?.length &&
        !builds.some(item => item.repo === repo)
      ) {
        throw new Error('has no release to publish')
      }
    } catch (error) {
      errors.push(`${repo} ${error.message}`)
    }
  }
  return {builds, errors}
}

// Publishes a built release of a plugin and adds it to index.json. Throws
// if anything is wrong.
export async function publishRelease({
  mirrorDir,
  codePath,
  manifestPath,
  build,
}) {
  const {repo: id, repoId, tag, sha, notes = '', date} = build
  if (!ID_PATTERN.test(id ?? '')) {
    throw new Error(`invalid plugin ID: ${id}`)
  }
  if (!SHA_PATTERN.test(sha ?? '')) {
    throw new Error(`${id}: invalid commit SHA: ${sha}`)
  }
  let checked
  try {
    checked = await checkPlugin({codePath, manifestPath})
  } catch (error) {
    throw new Error(`${id} ${tag}: ${error.message}`)
  }
  const {code, manifestText, manifest} = checked
  if (!tagMatchesVersion(tag, manifest.version)) {
    throw new Error(
      `${id}: the release ${tag} does not match the manifest's version ${manifest.version}`
    )
  }

  const index = readIndex(mirrorDir)
  const plugin = index.plugins.find(p => p.id === id)
  const sameTag = plugin?.versions?.find(v => v.tag === tag)
  if (sameTag) {
    if (sameTag.sha !== sha) {
      throw new Error(`${id}: the tag ${tag} now points to another commit`)
    }
    return sameTag
  }
  // a plugin has no key yet while all its releases were rejected
  if (plugin?.key && plugin.key !== manifest.key) {
    throw new Error(
      `${id} ${tag}: the key "${manifest.key}" differs from the plugin's key "${plugin.key}"`
    )
  }
  const conflict = index.plugins.find(
    p => p.key === manifest.key && p.id !== id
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

  const version = {
    version: manifest.version,
    tag,
    sha,
    sha256: createHash('sha256').update(code).digest('hex'),
    pluginApi: manifest.pluginApi,
    date,
    notes,
  }
  const versions = [...(plugin?.versions ?? []), version].sort((a, b) =>
    `${b.date}`.localeCompare(`${a.date}`)
  )
  // the plugin is described by its newest release
  const newest = versions[0] === version || !plugin?.name ? manifest : plugin
  const entry = {
    id,
    repoId: plugin?.repoId ?? repoId,
    key: manifest.key,
    name: newest.name,
    description: newest.description,
    versions,
    ...(plugin?.rejected ? {rejected: plugin.rejected} : {}),
  }
  index.plugins = [...index.plugins.filter(p => p.id !== id), entry]
  writeIndex(mirrorDir, index)
  return version
}

// Records in index.json that a release failed, so that it is not tried
// again; the author fixes it with a new release
export function rejectRelease(mirrorDir, build, reason) {
  const index = readIndex(mirrorDir)
  const plugin = index.plugins.find(p => p.id === build.repo) ?? {
    id: build.repo,
    repoId: build.repoId,
    versions: [],
  }
  const rejected = (plugin.rejected ?? []).filter(r => r.tag !== build.tag)
  plugin.rejected = [...rejected, {tag: build.tag, sha: build.sha, reason}]
  index.plugins = [...index.plugins.filter(p => p.id !== build.repo), plugin]
  writeIndex(mirrorDir, index)
}

// Lists in index.json only the plugins in `ids`; their files stay
export function pruneIndex(mirrorDir, ids) {
  const index = readIndex(mirrorDir)
  index.plugins = index.plugins.filter(plugin => ids.includes(plugin.id))
  writeIndex(mirrorDir, index)
}

// Publishes the releases the build jobs produced, build <i> of the plan in
// <artifacts>/plugin-<i>/{plugin.js,manifest.json}, after dropping plugins
// the listing no longer names from the index. A release that failed to
// build or does not pass the checks is left out and recorded as rejected.
// Returns the errors, including those of the plan.
export async function publishAll({mirrorDir, artifactsDir, plan, listed}) {
  mkdirSync(mirrorDir, {recursive: true})
  // first, so that a key a removed plugin used is free again
  pruneIndex(mirrorDir, listed)
  const errors = [...plan.errors]
  for (const [i, build] of plan.builds.entries()) {
    const dir = join(artifactsDir, `plugin-${i}`)
    try {
      if (!existsSync(join(dir, 'plugin.js'))) {
        throw new Error(`${build.repo} ${build.tag}: no build`)
      }
      // eslint-disable-next-line no-await-in-loop
      await publishRelease({
        mirrorDir,
        codePath: join(dir, 'plugin.js'),
        manifestPath: join(dir, 'manifest.json'),
        build,
      })
    } catch (error) {
      rejectRelease(mirrorDir, build, error.message)
      errors.push(error.message)
    }
  }
  return errors
}

// The GitHub API, read with `token`
export function githubApi(token, fetchFn = fetch) {
  const get = async path => {
    const response = await fetchFn(`https://api.github.com${path}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        ...(token ? {Authorization: `Bearer ${token}`} : {}),
      },
    })
    if (!response.ok) {
      throw new Error(`could not be read from GitHub (${response.status})`)
    }
    return response.json()
  }
  return {
    repo: repo => get(`/repos/${repo}`),
    releases: repo => get(`/repos/${repo}/releases?per_page=100`),
    commit: async (repo, tag) =>
      (await get(`/repos/${repo}/commits/${encodeURIComponent(tag)}`)).sha,
  }
}
