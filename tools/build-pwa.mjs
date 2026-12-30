import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = fileURLToPath(new URL('../dist/', import.meta.url))
const template = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8')
const files = {}
for (const entry of await readdir(out, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || entry.name === 'sw.js') continue
  const file = join(entry.parentPath, entry.name)
  const key = file.slice(out.length).split(sep).join('/')
  files[key] =
    'sha256-' +
    createHash('sha256')
      .update(await readFile(file))
      .digest('base64')
}
const list = JSON.stringify(files, Object.keys(files).sort())
const version = createHash('sha256').update(template).update(list).digest('hex').slice(0, 20)
await writeFile(
  join(out, 'sw.js'),
  'const version = ' + JSON.stringify(version) + '\nconst files = ' + list + '\n' + template,
)
console.log('Offline build', version, Object.keys(files).length, 'files')
