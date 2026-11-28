// Publishes the plugins the build jobs produced into the mirror's site.
//
// Usage: node publish-all.mjs <site dir> <artifacts dir> <matrix.json>
//
// Fails at the end if any plugin was left out, after publishing the others.
import {readFileSync} from 'node:fs'
import {publishAll} from './mirror.mjs'

const [mirrorDir, artifactsDir, matrixPath] = process.argv.slice(2)
const matrix = JSON.parse(readFileSync(matrixPath, 'utf8'))
const errors = await publishAll({mirrorDir, artifactsDir, matrix})
errors.forEach(message => console.error(`Error: ${message}`))
process.exit(errors.length > 0 ? 1 : 0)
