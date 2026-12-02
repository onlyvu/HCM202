import { defineConfig } from 'vite'

const apiTarget = process.env.API_PROXY_TARGET || 'http://127.0.0.1:3001'

export default defineConfig({
  server: {
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: false,
      },
      '/health': {
        target: apiTarget,
        changeOrigin: false,
      },
      '/ready': {
        target: apiTarget,
        changeOrigin: false,
      },
      '/socket.io': {
        target: apiTarget,
        ws: true,
        changeOrigin: false,
        configure: (proxy) => {
          proxy.on('error', () => {})
          proxy.on('proxyReqWs', (_proxyReq, _req, socket) => {
            socket.on('error', () => {})
          })
        },
      },
    },
  },
})
