import { EventEmitter } from 'events'
import { SshManager } from './ssh-manager'
import { TelnetManager } from './telnet-manager'

export type SessionType = 'ssh' | 'telnet'
export type SessionStatus = 'connecting' | 'connected' | 'disconnected' | 'error'

export interface SessionConfig {
  type: SessionType
  host: string
  port: number
  username?: string
  password?: string
  privateKey?: string
}

export interface Session {
  id: string
  config: SessionConfig
  status: SessionStatus
  createdAt: number
  outputBuffer: string[]
}

export class SessionManager extends EventEmitter {
  private sessions = new Map<string, Session>()
  private sshManagers = new Map<string, SshManager>()
  private telnetManagers = new Map<string, TelnetManager>()
  private nextId = 1

  async createSession(config: SessionConfig): Promise<string> {
    const id = String(this.nextId++)
    const session: Session = {
      id,
      config,
      status: 'connecting',
      createdAt: Date.now(),
      outputBuffer: []
    }
    this.sessions.set(id, session)

    if (config.type === 'ssh') {
      const mgr = new SshManager()
      this.sshManagers.set(id, mgr)
      mgr.on('data', (data: string) => this.handleData(id, data))
      mgr.on('close', () => this.handleClose(id))
      mgr.on('error', (err: Error) => this.handleError(id, err))
      await mgr.connect(config)
    } else {
      const mgr = new TelnetManager()
      this.telnetManagers.set(id, mgr)
      mgr.on('data', (data: string) => this.handleData(id, data))
      mgr.on('close', () => this.handleClose(id))
      mgr.on('error', (err: Error) => this.handleError(id, err))
      await mgr.connect(config)
    }

    session.status = 'connected'
    this.emit('session:status', { id, status: 'connected' })
    return id
  }

  closeSession(id: string): void {
    this.sshManagers.get(id)?.disconnect()
    this.sshManagers.delete(id)
    this.telnetManagers.get(id)?.disconnect()
    this.telnetManagers.delete(id)
    const session = this.sessions.get(id)
    if (session) {
      session.status = 'disconnected'
      this.emit('session:status', { id, status: 'disconnected' })
    }
    this.sessions.delete(id)
  }

  sendInput(id: string, data: string): void {
    this.sshManagers.get(id)?.write(data)
    this.telnetManagers.get(id)?.write(data)
  }

  resize(id: string, cols: number, rows: number): void {
    this.sshManagers.get(id)?.resize(cols, rows)
  }

  listSessions(): Session[] {
    return Array.from(this.sessions.values())
  }

  getSession(id: string): Session | undefined {
    return this.sessions.get(id)
  }

  getOutputBufferLength(id: string): number {
    return this.sessions.get(id)?.outputBuffer.length ?? 0
  }

  readOutputFrom(id: string, fromIndex: number): string[] {
    const session = this.sessions.get(id)
    if (!session) return []
    return session.outputBuffer.slice(fromIndex)
  }

  readOutput(id: string, lines = 100): string[] {
    const session = this.sessions.get(id)
    if (!session) return []
    return session.outputBuffer.slice(-lines)
  }

  private handleData(id: string, data: string): void {
    const session = this.sessions.get(id)
    if (!session) return
    session.outputBuffer.push(...data.split('\n'))
    if (session.outputBuffer.length > 5000) {
      session.outputBuffer.splice(0, session.outputBuffer.length - 5000)
    }
    this.emit('session:data', { id, data })
  }

  private handleClose(id: string): void {
    const session = this.sessions.get(id)
    if (session) session.status = 'disconnected'
    this.emit('session:status', { id, status: 'disconnected' })
  }

  private handleError(id: string, err: Error): void {
    const session = this.sessions.get(id)
    if (session) session.status = 'error'
    this.emit('session:status', { id, status: 'error', error: err.message })
  }
}
