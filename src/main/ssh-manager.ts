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
        // exec + pty: 쉘 기동 전에 PROMPT_COMMAND 환경변수 설정 → 에코 없음
        const initCmd =
          'export PROMPT_COMMAND=\'printf "\\033]7;file://$(hostname -f 2>/dev/null || hostname)${PWD}\\007"\';' +
          'printf "\\033]7;file://$(hostname -f 2>/dev/null || hostname)${PWD}\\007";' +
          'exec ${SHELL:-bash} -i'
        this.client.exec(initCmd, { pty: { term: 'xterm-256color' } }, (err, stream) => {
          if (err) return reject(err)
          this.stream = stream
          stream.on('data', (data: Buffer) => this.emit('data', data))
          stream.stderr.on('data', (data: Buffer) => this.emit('data', data))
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

  // 별도 exec 채널 - PTY 오염 없이 명령 실행
  exec(command: string): Promise<string> {
    return new Promise((resolve, reject) => {
      this.client.exec(command, (err, stream) => {
        if (err) return reject(err)
        let out = ''
        stream.on('data', (d: Buffer) => (out += d.toString()))
        stream.stderr.on('data', (d: Buffer) => (out += d.toString()))
        stream.on('close', () => resolve(out))
      })
    })
  }

  write(data: string): void {
    this.stream?.write(data)
  }

  writeBytes(data: Buffer): void {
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
