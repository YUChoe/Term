/// <reference types="vite/client" />

export interface FileEntry {
  name: string
  type: 'd' | 'f' | 'l'
  permissions: string
  size: number
}

export interface Profile {
  id: string
  name: string
  type: 'ssh' | 'telnet'
  host: string
  port: number
  username?: string
  privateKey?: string
}

interface TermAPI {
  createSession(config: {
    type: 'ssh' | 'telnet'
    host: string
    port: number
    username?: string
    password?: string
    privateKey?: string
  }): Promise<string>
  closeSession(id: string): Promise<void>
  listSessions(): Promise<unknown[]>
  getMcpPort(): Promise<number>
  execSilent(id: string, command: string): Promise<string>
  listDirectory(id: string, cwd: string): Promise<FileEntry[]>

  sendInput(id: string, data: string): void
  sendInputBytes(id: string, data: number[]): void
  resize(id: string, cols: number, rows: number): void

  onData(cb: (payload: { id: string; data: Uint8Array }) => void): () => void
  onStatus(cb: (payload: { id: string; status: string; szrzAvailable?: boolean; error?: string }) => void): () => void

  listProfiles(): Promise<Profile[]>
  saveProfile(profile: Omit<Profile, 'id'> & { id?: string; password?: string }): Promise<Profile>
  deleteProfile(id: string): Promise<void>
  getPassword(id: string): Promise<string | undefined>

  saveFile(name: string, data: number[]): Promise<string | null>
}

declare interface Window {
  termAPI: TermAPI
}
