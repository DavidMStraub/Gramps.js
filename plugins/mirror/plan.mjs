// Reads the mirror's listing as JSON and prints the build matrix.
//
// Usage: node plan.mjs <listing.json> [--allow-refs]
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {planBuilds} from './mirror.mjs'

// The commit a branch or tag points to; for an annotated tag, its commit
function resolveRef(repo, ref) {
  const output = execFileSync(
    'git',
    ['ls-remote', `https://github.com/${repo}.git`, ref, `${ref}^{}`],
    {encoding: 'utf8'}
  )
  const lines = output.trim().split('\n').filter(Boolean)
  const line = lines.find(l => l.endsWith('^{}')) ?? lines[0]
  return line?.split('\t')[0]
}

const [listingPath, ...flags] = process.argv.slice(2)
try {
  const listing = JSON.parse(readFileSync(listingPath, 'utf8'))
  const matrix = await planBuilds(listing, {
    allowRefs: flags.includes('--allow-refs'),
    resolveRef,
  })
  console.log(JSON.stringify(matrix))
} catch (error) {
  console.error(`Error: ${error.message}`)
  process.exit(1)
}
