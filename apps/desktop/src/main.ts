import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, shell, utilityProcess, type UtilityProcess } from 'electron'

const currentData = join(app.getPath('userData'), 'lohu')
const legacyProfile = join(app.getPath('appData'), 'Hala')
const legacyData = join(legacyProfile, 'hala')
const useLegacyProfile = !existsSync(currentData) && existsSync(legacyData)
// Keep the existing Electron profile before requesting its single-instance lock.
if (useLegacyProfile) app.setPath('userData', legacyProfile)

const startupTimeout = 20_000
const shutdownTimeout = 5_000
let worker: UtilityProcess | undefined
let address: string | undefined
let quitting = false

function waitForPort(service: UtilityProcess) {
  return new Promise<number>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('The local service did not start in time.')),
      startupTimeout,
    )
    service.once('message', (port: unknown) => {
      clearTimeout(timer)
      if (typeof port === 'number' && Number.isInteger(port) && port > 0 && port <= 65_535) resolve(port)
      else
        reject(new Error(typeof port === 'string' ? port : 'The local service returned an invalid address.'))
    })
    service.once('exit', () => {
      clearTimeout(timer)
      reject(new Error('The local service exited before it was ready.'))
    })
  })
}

async function openWorkbench() {
  const existing = BrowserWindow.getAllWindows()[0]
  if (existing) {
    if (existing.isMinimized()) existing.restore()
    existing.focus()
    return
  }
  if (!address || quitting) return
  const window = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 680,
    minHeight: 480,
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  })
  window.webContents.on('will-frame-navigate', (event) => {
    if (new URL(event.url).origin !== address) event.preventDefault()
  })
  window.webContents.on('will-redirect', (event, url) => {
    if (new URL(url).origin !== address) event.preventDefault()
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    const target = new URL(url)
    if (target.protocol === 'https:' || target.protocol === 'http:') {
      void shell.openExternal(target.href).catch((error: unknown) => console.error(error))
    }
    return { action: 'deny' }
  })
  await window.loadURL(address)
  window.show()
}

async function start() {
  await app.whenReady()
  const root = app.getAppPath()
  const assets = app.isPackaged ? join(root, 'workbench') : join(root, '../web/dist')
  const data = useLegacyProfile ? legacyData : currentData
  const service = utilityProcess.fork(join(root, 'dist/server.js'), [assets, data], {
    serviceName: 'Lohu Agent',
  })
  worker = service
  service.once('exit', () => {
    worker = undefined
    if (address && !quitting) {
      dialog.showErrorBox('Lohu', 'The local service stopped unexpectedly. Restart Lohu to resume your work.')
      app.quit()
    }
  })
  address = 'http://127.0.0.1:' + (await waitForPort(service))
  await openWorkbench()
}

function reportStartupError(error: unknown) {
  if (quitting) return
  dialog.showErrorBox('Lohu', error instanceof Error ? error.message : 'The workbench could not be opened.')
  app.quit()
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => void openWorkbench().catch(reportStartupError))
  app.on('activate', () => void openWorkbench().catch(reportStartupError))
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
  app.on('before-quit', (event) => {
    if (!worker) return
    event.preventDefault()
    if (quitting) return
    quitting = true
    const service = worker
    const timer = setTimeout(() => service.kill(), shutdownTimeout)
    service.once('exit', () => {
      clearTimeout(timer)
      app.quit()
    })
    service.postMessage('stop')
  })
  void start().catch(reportStartupError)
}
