// A server for a browser test: the viewer's, which also serves a prototype
// written in the test, beside those in prototypes/.
import { createServer } from 'node:http'
import { viewerServer } from '../tools/serve.js'

/** Serves `prototype`, by its id. Returns the address of the viewer showing it, and `close()`. */
export async function serving(prototype) {
  const viewer = viewerServer()
  const server = createServer((request, response) => {
    if (new URL(request.url, 'http://localhost').pathname === `/prototypes/${prototype.id}.json`) {
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' }).end(JSON.stringify(prototype))
      return
    }
    viewer.emit('request', request, response)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${server.address().port}/viewer/?prototype=${prototype.id}`, close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections() }) }
}
