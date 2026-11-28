// Adds a built plugin to a mirror directory, for testing a local mirror.
//
// Usage: node publish.mjs <mirror dir> <plugin dir> <owner/repo> [<sha>]
//
// <sha> is the commit the plugin was built from. Without it, a hash of the
// plugin's files stands in.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {publishPlugin} from './mirror.mjs'

const [mirrorDir, pluginDir, id, shaArg] = process.argv.slice(2)
if (!mirrorDir || !pluginDir || !id) {
  console.error(
    'Usage: node publish.mjs <mirror dir> <plugin dir> <owner/repo> [<sha>]'
  )
  process.exit(1)
}
const codePath = join(pluginDir, 'dist', 'plugin.js')
const manifestPath = join(pluginDir, 'manifest.json')
const sha =
  shaArg ??
  createHash('sha1')
    .update(readFileSync(codePath))
    .update(readFileSync(manifestPath))
    .digest('hex')

try {
  const entry = await publishPlugin({
    mirrorDir,
    codePath,
    manifestPath,
    id,
    sha,
  })
  console.log(`Published ${id} at ${sha}`)
  console.log(JSON.stringify(entry))
} catch (error) {
  console.error(`Error: ${error.message}`)
  process.exit(1)
}
