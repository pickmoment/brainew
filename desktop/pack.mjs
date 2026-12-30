import { access, copyFile, cp, lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import electron from 'electron'

const root = fileURLToPath(new URL('../', import.meta.url))
const modules = path.join(root, 'node_modules')
const runtime = path.dirname(electron)
if (path.resolve(runtime) !== path.resolve(modules, 'electron', 'dist'))
  throw new Error('Use the project Electron distribution for packaging.')
const dist = path.join(root, 'dist')
const release = path.join(root, 'release')
const output = path.join(release, 'Brain Isles')
const main = 'desktop/main.cjs'
const { name, version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
if (process.platform !== 'win32') throw new Error('Packaging requires the Windows Electron distribution.')
await access(path.join(runtime, 'electron.exe'))
await access(path.join(dist, 'index.html'))
await access(path.join(dist, 'art/app.ico'))
await mkdir(release, { recursive: true })
if ((await lstat(release)).isSymbolicLink()) throw new Error('Expected a local release directory.')

const stage = await mkdtemp(path.join(release, '.build-'))
try {
  await cp(runtime, stage, {
    recursive: true,
    filter: (source) =>
      !['default_app.asar', 'version'].includes(path.basename(source)) && !source.endsWith('.pdb'),
  })
  await rename(path.join(stage, 'electron.exe'), path.join(stage, 'Brain Isles.exe'))

  // Only the bundled site, the main process and a runtime manifest are shipped.
  const app = path.join(stage, 'resources', 'app')
  await mkdir(path.join(app, 'desktop'), { recursive: true })
  await copyFile(path.join(root, main), path.join(app, main))
  await writeFile(path.join(app, 'package.json'), JSON.stringify({ name, version, main }, null, 2))
  await cp(dist, path.join(app, 'dist'), {
    recursive: true,
    filter: (source) => !source.endsWith('.map'),
  })

  const licenses = path.join(stage, 'licenses')
  await mkdir(licenses)
  for (const [source, target] of [
    ['@fontsource-variable/inter/LICENSE', 'Inter.txt'],
    ['@fontsource-variable/noto-sans-jp/LICENSE', 'Noto-Sans-JP.txt'],
    ['@fontsource-variable/noto-sans-sc/LICENSE', 'Noto-Sans-SC.txt'],
    ['@fontsource-variable/noto-sans-tc/LICENSE', 'Noto-Sans-TC.txt'],
    ['phaser/LICENSE.md', 'Phaser.md'],
    ['eventemitter3/LICENSE', 'EventEmitter3.txt'],
    ['vite/LICENSE.md', 'Vite.md'],
  ])
    await copyFile(path.join(modules, source), path.join(licenses, target))

  await copyFile(path.join(dist, 'licenses/Pretendard.txt'), path.join(licenses, 'Pretendard.txt'))
  // Check ownership before replacing an existing release.
  const existing = await lstat(output).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (existing) {
    if (!existing.isDirectory()) throw new Error('Expected a local release folder.')
    const previous = JSON.parse(await readFile(path.join(output, 'resources/app/package.json'), 'utf8'))
    if (previous.name !== name || previous.main !== main) throw new Error('Unexpected release contents.')
    await rm(output, { recursive: true, maxRetries: 3 })
  }
  await rename(stage, output)
  console.log(path.join(output, 'Brain Isles.exe'))
} finally {
  await rm(stage, { recursive: true, force: true, maxRetries: 3 })
}
