import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { join } from 'path'
import { SessionManager, SessionConfig } from './session-manager'
import { McpServerHost } from './mcp-server'

const MCP_PORT = 7337

let mainWindow: BrowserWindow | null = null
const sessionManager = new SessionManager()
const mcpHost = new McpServerHost(sessionManager)

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    backgroundColor: '#1e1e2e',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// session:data → renderer 전달
sessionManager.on('session:data', ({ id, data }: { id: string; data: string }) => {
  mainWindow?.webContents.send('session:data', { id, data })
})

sessionManager.on(
  'session:status',
  (payload: { id: string; status: string; error?: string }) => {
    mainWindow?.webContents.send('session:status', payload)
  }
)

// IPC handlers
ipcMain.handle('session:create', (_e, config: SessionConfig) =>
  sessionManager.createSession(config)
)
ipcMain.handle('session:close', (_e, id: string) => sessionManager.closeSession(id))
ipcMain.handle('session:list', () => sessionManager.listSessions())

ipcMain.on('terminal:input', (_e, { id, data }: { id: string; data: string }) => {
  sessionManager.sendInput(id, data)
})

ipcMain.on('terminal:resize', (_e, { id, cols, rows }: { id: string; cols: number; rows: number }) => {
  sessionManager.resize(id, cols, rows)
})

ipcMain.handle('mcp:port', () => MCP_PORT)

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
