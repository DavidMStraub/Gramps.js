// Publishes the releases the build jobs produced into the mirror's site.
//
// Usage: node publish-all.mjs <site dir> <artifacts dir> <plan.json>
//          <listing.json>
//
// Fails at the end if a release was left out or the plan had errors, after
// publishing the others.
import {readFileSync} from 'node:fs'
import {publishAll, readListing} from './mirror.mjs'

const [mirrorDir, artifactsDir, planPath, listingPath] = process.argv.slice(2)
const plan = JSON.parse(readFileSync(planPath, 'utf8'))
const listed = readListing(JSON.parse(readFileSync(listingPath, 'utf8')))
const errors = await publishAll({mirrorDir, artifactsDir, plan, listed})
errors.forEach(message => console.error(`Error: ${message}`))
process.exit(errors.length > 0 ? 1 : 0)
