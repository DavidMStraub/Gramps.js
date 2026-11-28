// Serves a mirror directory with CORS, for testing a local mirror
//
// Usage: node serve.mjs <mirror dir> [<port>]
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname, join, resolve, sep} from 'node:path'

const [dirArg, portArg] = process.argv.slice(2)
if (!dirArg) {
  console.error('Usage: node serve.mjs <mirror dir> [<port>]')
  process.exit(1)
}
const root = resolve(dirArg)
const port = Number(portArg ?? 8003)

const TYPES = {'.js': 'text/javascript', '.json': 'application/json'}

createServer(async (req, res) => {
  const {pathname} = new URL(req.url, 'http://localhost')
  const path = resolve(join(root, decodeURIComponent(pathname)))
  const type = TYPES[extname(path)]
  if (!path.startsWith(root + sep) || !type) {
    res.writeHead(404).end()
    return
  }
  try {
    const body = await readFile(path)
    res
      .writeHead(200, {
        'Content-Type': type,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      })
      .end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, () => {
  console.log(`Serving ${root} at http://localhost:${port}`)
})
