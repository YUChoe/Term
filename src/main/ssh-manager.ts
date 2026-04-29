import { EventEmitter } from 'events'
import { Client, ConnectConfig } from 'ssh2'
import type { SessionConfig } from './session-manager'

export class SshManager extends EventEmitter {
  private client: Client
  private stream: import('ssh2').ClientChannel | null = null

  constructor() {
    super()
    this.client = new Client()
  }

  connect(config: SessionConfig): Promise<void> {
    return new Promise((resolve, reject) => {
      const opts: ConnectConfig = {
        host: config.host,
        port: config.port,
        username: config.username,
        password: config.password,
        privateKey: config.privateKey,
        keepaliveInterval: 10000,
        readyTimeout: 20000
      }

      this.client.on('ready', () => {
        this.client.shell({ term: 'xterm-256color' }, (err, stream) => {
          if (err) return reject(err)
          this.stream = stream
          stream.on('data', (data: Buffer) => this.emit('data', data.toString()))
          stream.stderr.on('data', (data: Buffer) => this.emit('data', data.toString()))
          stream.on('close', () => this.emit('close'))
          resolve()
        })
      })

      this.client.on('error', (err) => {
        this.emit('error', err)
        reject(err)
      })

      this.client.connect(opts)
    })
  }

  write(data: string): void {
    this.stream?.write(data)
  }

  resize(cols: number, rows: number): void {
    this.stream?.setWindow(rows, cols, 0, 0)
  }

  disconnect(): void {
    this.stream?.end()
    this.client.end()
  }
}
