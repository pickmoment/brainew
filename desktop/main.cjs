const { app, BrowserWindow, Menu, net, protocol, session } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const title = 'Brain Isles'
const dist = path.join(__dirname, '..', 'dist')
const startUrl = 'isles://game/index.html'
const policy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob: data:",
  "connect-src 'self' blob: data:",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

// A fixed local origin keeps saves independent of the installation directory.
protocol.registerSchemesAsPrivileged([
  { scheme: 'isles', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
])

async function serveAsset(request) {
  const url = new URL(request.url)
  if (url.host !== 'game' || request.method !== 'GET') return new Response(null, { status: 403 })
  try {
    const file = path.resolve(dist, decodeURIComponent(url.pathname.slice(1)))
    const relative = path.relative(dist, file)
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || relative.includes(':')) {
      return new Response(null, { status: 403 })
    }
    const asset = await net.fetch(pathToFileURL(file).href)
    const headers = new Headers(asset.headers)
    headers.set('Content-Security-Policy', policy)
    return new Response(asset.body, { status: asset.status, headers })
  } catch {
    return new Response(null, { status: 404 })
  }
}

let window
async function launch() {
  Menu.setApplicationMenu(null)
  const profile = session.defaultSession
  profile.protocol.handle('isles', serveAsset)
  profile.setPermissionCheckHandler(() => false)
  profile.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
  profile.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'ftp://*/*'] },
    (_request, respond) => respond({ cancel: true }),
  )
  profile.on('will-download', (event, item) => {
    if (!item.getURL().startsWith('blob:isles://game/')) event.preventDefault()
  })

  window = new BrowserWindow({
    title,
    width: 1280,
    height: 820,
    minWidth: 880,
    minHeight: 640,
    icon: path.join(dist, 'art', 'app.ico'),
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#a7def5',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      devTools: false,
      webviewTag: false,
      spellcheck: false,
    },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  if (process.env.BRAIN_ISLES_HIDDEN !== '1') window.once('ready-to-show', () => window.show())
  await window.loadURL(startUrl)
}

app
  .whenReady()
  .then(launch)
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })
app.on('window-all-closed', () => app.quit())
