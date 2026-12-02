import { createServer } from 'node:http'
import { Server } from 'socket.io'

const server = createServer((request, response) => {
  const healthy = request.method === 'GET' && request.url === '/health'
  response.writeHead(healthy ? 200 : 404, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(healthy ? { status: 'ok' } : { error: 'not_found' }))
})
const io = new Server(server, { serveClient: false })
io.on('connection', socket => socket.emit('clock.sync', { serverTime: Date.now() }))
server.listen(Number(process.env.PORT || 3001), '127.0.0.1')
