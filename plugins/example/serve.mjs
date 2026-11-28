// Serves dist/plugin.js with CORS, for the app's developer mode
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const dist = join(dirname(fileURLToPath(import.meta.url)), 'dist')
const port = Number(process.env.PORT ?? 8002)

createServer(async (req, res) => {
  const {pathname} = new URL(req.url, 'http://localhost')
  if (pathname !== '/plugin.js') {
    res.writeHead(404).end()
    return
  }
  try {
    const body = await readFile(join(dist, 'plugin.js'))
    res
      .writeHead(200, {
        'Content-Type': 'text/javascript',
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
