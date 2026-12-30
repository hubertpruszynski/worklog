import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'

const hash = createHash('sha256')
for (const file of ['index.html', 'package-lock.json', 'vite.config.js', 'build-worker.js']) hash.update(readFileSync(file))
for (const dir of ['src', 'public']) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => `${entry.parentPath}/${entry.name}`).sort()
  for (const file of files) hash.update(readFileSync(file))
}

export default defineConfig({
  base: './',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\//, priority: 2 },
            { name: 'ui', test: /node_modules\// }
          ]
        }
      }
    }
  },
  define: {
    __CO3_LOGO__: JSON.stringify(`data:image/png;base64,${readFileSync('public/co3.png').toString('base64')}`),
    __RELEASE__: JSON.stringify(`v${process.env.npm_package_version}`),
    __BUILD__: JSON.stringify(hash.digest('hex').slice(0, 8))
  },
  plugins: [react(), tailwindcss(), {
    name: 'production-csp',
    apply: 'build',
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: {
        'http-equiv': 'Content-Security-Policy',
        // Radix inserts style elements for scroll locking using the device's scrollbar width.
        content: "default-src 'self'; img-src 'self' data:; style-src-elem 'self' 'unsafe-inline'; connect-src 'self' https://api.atlassian.com https://openholidaysapi.org https://api.open-meteo.com https://archive-api.open-meteo.com https://air-quality-api.open-meteo.com https://geocoding-api.open-meteo.com https://raw.githubusercontent.com/james-see/everydayisaholiday/main/docs/holidays.json https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/births/; object-src 'none'; base-uri 'none'; form-action 'none'"
      }, injectTo: 'head-prepend' }]
    }
  }]
})
