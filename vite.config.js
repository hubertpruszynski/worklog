import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'

const hash = createHash('sha256')
for (const file of ['index.html', 'package-lock.json', 'vite.config.js', 'build-worker.js']) hash.update(readFileSync(file))
for (const dir of ['src', 'public']) {
  for (const file of readdirSync(dir).sort()) hash.update(readFileSync(`${dir}/${file}`))
}

export default defineConfig({
  base: './',
  define: {
    __RELEASE__: JSON.stringify(`v${process.env.npm_package_version}`),
    __BUILD__: JSON.stringify(hash.digest('hex').slice(0, 8))
  },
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
