import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react(), {
    name: 'production-csp',
    apply: 'build',
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "default-src 'self'; connect-src 'self' https://api.atlassian.com; object-src 'none'; base-uri 'none'; form-action 'none'"
      }, injectTo: 'head-prepend' }]
    }
  }]
})
