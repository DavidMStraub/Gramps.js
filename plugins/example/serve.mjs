// Serves dist/plugin.js and manifest.json with CORS, for the app's
// developer mode
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const port = Number(process.env.PORT ?? 8002)

const FILES = {
  '/plugin.js': {
    path: join(root, 'dist', 'plugin.js'),
    type: 'text/javascript',
  },
  '/manifest.json': {
    path: join(root, 'manifest.json'),
    type: 'application/json',
  },
}

createServer(async (req, res) => {
  const file = FILES[new URL(req.url, 'http://localhost').pathname]
  if (!file) {
    res.writeHead(404).end()
    return
  }
  try {
    const body = await readFile(file.path)
    res
      .writeHead(200, {
        'Content-Type': file.type,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      })
      .end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, () => {
  console.log(`Serving http://localhost:${port}/plugin.js`)
})
