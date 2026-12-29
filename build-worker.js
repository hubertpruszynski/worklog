import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const worker = readFileSync('src/sw.js', 'utf8')
const assets = ['index.html', ...readdirSync('public').sort(), ...readdirSync('dist/assets').sort().map(file => `assets/${file}`)]
const hash = createHash('sha256').update(worker).update(JSON.stringify(assets))
for (const file of assets) hash.update(readFileSync(`dist/${file}`))
writeFileSync('dist/sw.js', worker.replace('BUILD_ID', hash.digest('hex')).replace('BUILD_ASSETS', JSON.stringify(assets)))
