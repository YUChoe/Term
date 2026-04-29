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

export interface FileEntry {
  name: string
  type: 'd' | 'f' | 'l'
  permissions: string
  size: number
}

export interface Session {
  id: string
  config: SessionConfig
  status: SessionStatus
  createdAt: number
  outputBuffer: string[]
  szrzAvailable: boolean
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
      outputBuffer: [],
      szrzAvailable: false
    }
    this.sessions.set(id, session)

    if (config.type === 'ssh') {
      const mgr = new SshManager()
      this.sshManagers.set(id, mgr)
      mgr.on('data', (data: Buffer) => this.handleData(id, data))
      mgr.on('close', () => this.handleClose(id))
      mgr.on('error', (err: Error) => this.handleError(id, err))
      await mgr.connect(config)
      // sz/rz 가용 여부 비동기 확인 (파이프 없이 &&로 체인)
      mgr.exec('which sz 2>/dev/null && which rz 2>/dev/null && echo "available"').then((out) => {
        session.szrzAvailable = out.includes('available')
        this.emit('session:status', {
          id,
          status: 'connected',
          szrzAvailable: session.szrzAvailable
        })
      })
    } else {
      const mgr = new TelnetManager()
      this.telnetManagers.set(id, mgr)
      mgr.on('data', (data: string) => this.handleData(id, Buffer.from(data)))
      mgr.on('close', () => this.handleClose(id))
      mgr.on('error', (err: Error) => this.handleError(id, err))
      await mgr.connect(config)
    }

    session.status = 'connected'
    this.emit('session:status', { id, status: 'connected', szrzAvailable: false })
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

  sendInputBytes(id: string, data: Buffer): void {
    this.sshManagers.get(id)?.writeBytes(data)
  }

  resize(id: string, cols: number, rows: number): void {
    this.sshManagers.get(id)?.resize(cols, rows)
  }

  async execSilent(id: string, command: string): Promise<string> {
    const mgr = this.sshManagers.get(id)
    if (!mgr) throw new Error('SSH 세션이 아닙니다')
    return mgr.exec(command)
  }

  async getCwd(id: string): Promise<string> {
    const out = await this.execSilent(id, 'pwd')
    return out.trim()
  }

  async listDirectory(id: string, cwd: string): Promise<FileEntry[]> {
    const out = await this.execSilent(
      id,
      `ls -la --color=never "${cwd}" 2>/dev/null`
    )
    const entries: FileEntry[] = []

    for (const line of out.split('\n')) {
      if (!line.trim() || line.startsWith('total')) continue
      const m = line.match(/^([dlrwxst-]{10})\s+\d+\s+\S+\s+\S+\s+(\d+)\s+.{12,15}\s+(.+)$/)
      if (!m) continue
      const [, perms, sizeStr, name] = m
      if (name === '.' || name === '..') continue
      entries.push({
        name,
        type: perms[0] === 'd' ? 'd' : perms[0] === 'l' ? 'l' : 'f',
        permissions: perms,
        size: parseInt(sizeStr)
      })
    }

    // 디렉토리 우선, 이름 오름차순
    entries.sort((a, b) => {
      if (a.type !== b.type) {
        if (a.type === 'd') return -1
        if (b.type === 'd') return 1
      }
      return a.name.localeCompare(b.name)
    })
    return entries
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

  private handleData(id: string, data: Buffer): void {
    const session = this.sessions.get(id)
    if (!session) return
    // 텍스트 버퍼 (MCP용)
    session.outputBuffer.push(...data.toString().split('\n'))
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
