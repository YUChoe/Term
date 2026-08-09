import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { writeFileSync } from 'fs'
import { SessionManager, SessionConfig } from './session-manager'
import { McpServerHost } from './mcp-server'
import {
  listProfiles,
  saveProfile,
  deleteProfile,
  getPassword,
  ProfileWithPassword
} from './profile-manager'

const MCP_PORT = 7337

let mainWindow: BrowserWindow | null = null
const sessionManager = new SessionManager()
const mcpHost = new McpServerHost(sessionManager)

function createWindow(): void {
  const version = app.getVersion()
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: `JustTerm v${version}`,
    backgroundColor: '#1e1e2e',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('closed', () => { mainWindow = null })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// session:data (Buffer) → renderer
sessionManager.on('session:data', ({ id, data }: { id: string; data: Buffer }) => {
  mainWindow?.webContents.send('session:data', { id, data })
})

sessionManager.on('session:status', (payload: object) => {
  mainWindow?.webContents.send('session:status', payload)
})

// ── Session IPC ──────────────────────────────────────────────────────────
ipcMain.handle('session:create', (_e, config: SessionConfig) =>
  sessionManager.createSession(config)
)
ipcMain.handle('session:close', (_e, id: string) => sessionManager.closeSession(id))
ipcMain.handle('session:list', () => sessionManager.listSessions())
ipcMain.handle('session:execsilent', (_e, id: string, command: string) =>
  sessionManager.execSilent(id, command)
)
ipcMain.handle('session:listdir', (_e, id: string, cwd: string) =>
  sessionManager.listDirectory(id, cwd)
)

ipcMain.on('terminal:input', (_e, { id, data }: { id: string; data: string }) => {
  sessionManager.sendInput(id, data)
})
ipcMain.on('terminal:inputbytes', (_e, { id, data }: { id: string; data: number[] }) => {
  sessionManager.sendInputBytes(id, Buffer.from(data))
})
ipcMain.on('terminal:resize', (_e, { id, cols, rows }: { id: string; cols: number; rows: number }) => {
  sessionManager.resize(id, cols, rows)
})

// ── Profile IPC ──────────────────────────────────────────────────────────
ipcMain.handle('profiles:list', () => listProfiles())
ipcMain.handle('profiles:save', (_e, profile: ProfileWithPassword) => saveProfile(profile))
ipcMain.handle('profiles:delete', (_e, id: string) => deleteProfile(id))
ipcMain.handle('profiles:getPassword', (_e, id: string) => getPassword(id))

// ── File IPC ─────────────────────────────────────────────────────────────
ipcMain.handle('file:save', async (_e, name: string, data: number[]) => {
  if (!mainWindow) return null
  const { filePath, canceled } = await dialog.showSaveDialog(mainWindow, {
    defaultPath: name
  })
  if (canceled || !filePath) return null
  writeFileSync(filePath, Buffer.from(data))
  return filePath
})

ipcMain.handle('mcp:port', () => MCP_PORT)

// ── App lifecycle ────────────────────────────────────────────────────────
app.whenReady().then(async () => {
  await mcpHost.start(MCP_PORT)
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  mcpHost.stop()
  if (process.platform !== 'darwin') app.quit()
})
