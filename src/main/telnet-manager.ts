import { EventEmitter } from 'events'
import * as net from 'net'
import type { SessionConfig } from './session-manager'

// RFC 854 Telnet command codes
const IAC = 255
const WILL = 251
const WONT = 252
const DO = 253
const DONT = 254
const SB = 250
const SE = 240

export class TelnetManager extends EventEmitter {
  private socket: net.Socket | null = null

  connect(config: SessionConfig): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = new net.Socket()
      this.socket = socket

      socket.on('connect', () => resolve())
      socket.on('error', (err) => {
        this.emit('error', err)
        reject(err)
      })
      socket.on('close', () => this.emit('close'))
      socket.on('data', (data) => this.processData(data))

      socket.connect(config.port, config.host)
    })
  }

  write(data: string): void {
    this.socket?.write(data)
  }

  disconnect(): void {
    this.socket?.destroy()
    this.socket = null
  }

  private processData(data: Buffer): void {
    const output: number[] = []
    let i = 0

    while (i < data.length) {
      if (data[i] === IAC) {
        const cmd = data[i + 1]
        if (cmd === SB) {
          // subnegotiation: skip until IAC SE
          i += 2
          while (i < data.length - 1 && !(data[i] === IAC && data[i + 1] === SE)) i++
          i += 2
        } else if (cmd === WILL || cmd === WONT || cmd === DO || cmd === DONT) {
          const opt = data[i + 2]
          this.respond(cmd, opt)
          i += 3
        } else {
          i += 2
        }
      } else {
        output.push(data[i])
        i++
      }
    }

    if (output.length > 0) {
      this.emit('data', Buffer.from(output).toString())
    }
  }

  private respond(cmd: number, opt: number): void {
    if (!this.socket) return
    // refuse all options
    const reply = cmd === WILL ? DONT : WONT
    this.socket.write(Buffer.from([IAC, reply, opt]))
  }
}
