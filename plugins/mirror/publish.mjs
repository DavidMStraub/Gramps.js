// Adds a built plugin to a mirror directory, for testing a local mirror.
//
// Usage: node publish.mjs <mirror dir> <plugin dir> <owner/repo> [<tag>]
//
// The tag defaults to "v" and the manifest's version. A hash of the
// plugin's files stands in for the commit.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {publishRelease} from './mirror.mjs'

const [mirrorDir, pluginDir, repo, tagArg] = process.argv.slice(2)
if (!mirrorDir || !pluginDir || !repo) {
  console.error(
    'Usage: node publish.mjs <mirror dir> <plugin dir> <owner/repo> [<tag>]'
  )
  process.exit(1)
}
const codePath = join(pluginDir, 'dist', 'plugin.js')
const manifestPath = join(pluginDir, 'manifest.json')
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const sha = createHash('sha1')
  .update(readFileSync(codePath))
  .update(readFileSync(manifestPath))
  .digest('hex')
const build = {
  repo,
  tag: tagArg ?? `v${manifest.version}`,
  sha,
  notes: '',
  date: new Date().toISOString(),
}

try {
  const version = await publishRelease({
    mirrorDir,
    codePath,
    manifestPath,
    build,
  })
  console.log(`Published ${repo} ${version.tag} at ${version.sha}`)
} catch (error) {
  console.error(`Error: ${error.message}`)
  process.exit(1)
}
