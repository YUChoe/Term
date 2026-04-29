import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('termAPI', {
  createSession: (config: unknown) => ipcRenderer.invoke('session:create', config),
  closeSession: (id: string) => ipcRenderer.invoke('session:close', id),
  listSessions: () => ipcRenderer.invoke('session:list'),
  getMcpPort: () => ipcRenderer.invoke('mcp:port'),

  sendInput: (id: string, data: string) => ipcRenderer.send('terminal:input', { id, data }),
  resize: (id: string, cols: number, rows: number) =>
    ipcRenderer.send('terminal:resize', { id, cols, rows }),

  onData: (cb: (payload: { id: string; data: string }) => void) => {
    const handler = (_e: unknown, payload: { id: string; data: string }) => cb(payload)
    ipcRenderer.on('session:data', handler)
    return () => ipcRenderer.removeListener('session:data', handler)
  },
  onStatus: (cb: (payload: { id: string; status: string; error?: string }) => void) => {
    const handler = (_e: unknown, payload: { id: string; status: string; error?: string }) =>
      cb(payload)
    ipcRenderer.on('session:status', handler)
    return () => ipcRenderer.removeListener('session:status', handler)
  }
})
