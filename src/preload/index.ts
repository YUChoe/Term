import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('termAPI', {
  // ── Session ──────────────────────────────────────────────────────────
  createSession: (config: unknown) => ipcRenderer.invoke('session:create', config),
  closeSession: (id: string) => ipcRenderer.invoke('session:close', id),
  listSessions: () => ipcRenderer.invoke('session:list'),
  execSilent: (id: string, command: string) =>
    ipcRenderer.invoke('session:execsilent', id, command),
  listDirectory: (id: string, cwd: string) =>
    ipcRenderer.invoke('session:listdir', id, cwd),
  getMcpPort: () => ipcRenderer.invoke('mcp:port'),

  sendInput: (id: string, data: string) => ipcRenderer.send('terminal:input', { id, data }),
  sendInputBytes: (id: string, data: number[]) =>
    ipcRenderer.send('terminal:inputbytes', { id, data }),
  resize: (id: string, cols: number, rows: number) =>
    ipcRenderer.send('terminal:resize', { id, cols, rows }),

  onData: (cb: (payload: { id: string; data: Uint8Array }) => void) => {
    const handler = (_e: unknown, payload: { id: string; data: Buffer }) =>
      cb({ id: payload.id, data: new Uint8Array(payload.data) })
    ipcRenderer.on('session:data', handler)
    return () => ipcRenderer.removeListener('session:data', handler)
  },
  onStatus: (cb: (payload: { id: string; status: string; szrzAvailable?: boolean; error?: string }) => void) => {
    const handler = (_e: unknown, payload: { id: string; status: string; szrzAvailable?: boolean; error?: string }) =>
      cb(payload)
    ipcRenderer.on('session:status', handler)
    return () => ipcRenderer.removeListener('session:status', handler)
  },

  // ── Profiles ─────────────────────────────────────────────────────────
  listProfiles: () => ipcRenderer.invoke('profiles:list'),
  saveProfile: (profile: unknown) => ipcRenderer.invoke('profiles:save', profile),
  deleteProfile: (id: string) => ipcRenderer.invoke('profiles:delete', id),
  getPassword: (id: string) => ipcRenderer.invoke('profiles:getPassword', id),

  // ── File ─────────────────────────────────────────────────────────────
  saveFile: (name: string, data: number[]) => ipcRenderer.invoke('file:save', name, data)
})
