/// <reference types="vite/client" />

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
  sendInput(id: string, data: string): void
  resize(id: string, cols: number, rows: number): void
  onData(cb: (payload: { id: string; data: string }) => void): () => void
  onStatus(
    cb: (payload: { id: string; status: string; error?: string }) => void
  ): () => void
}

declare interface Window {
  termAPI: TermAPI
}
