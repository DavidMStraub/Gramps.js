// Finds the releases to build and prints the build matrix.
//
// Usage: node plan.mjs <listing.json> <index.json> <plan.json>
//          [--allow-prereleases] [--require-release]
//
// Reads the GitHub API with the token in GITHUB_TOKEN, writes the plan to
// <plan.json> for the publish job, and prints {include: [{index, repo, sha}]}.
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {githubApi, planReleases} from './mirror.mjs'

const [listingPath, indexPath, planPath, ...flags] = process.argv.slice(2)
try {
  const listing = JSON.parse(readFileSync(listingPath, 'utf8'))
  const index = existsSync(indexPath)
    ? JSON.parse(readFileSync(indexPath, 'utf8'))
    : {plugins: []}
  const plan = await planReleases(listing, index, {
    github: githubApi(process.env.GITHUB_TOKEN),
    allowPrereleases: flags.includes('--allow-prereleases'),
    requireRelease: flags.includes('--require-release'),
  })
  writeFileSync(planPath, JSON.stringify(plan))
  plan.errors.forEach(message => console.error(`Error: ${message}`))
  const include = plan.builds.map(({repo, sha}, index) => ({index, repo, sha}))
  console.log(JSON.stringify({include}))
} catch (error) {
  console.error(`Error: ${error.message}`)
  process.exit(1)
}
