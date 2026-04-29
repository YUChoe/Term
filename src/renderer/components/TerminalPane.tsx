import React, { useEffect, useRef } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Sentry, Browser } from 'zmodem.js/src/zmodem_browser'
import '@xterm/xterm/css/xterm.css'
import styles from './TerminalPane.module.css'

interface Props {
  sessionId: string
  visible: boolean
  pendingUpload: React.MutableRefObject<FileList | null>
  onCwdChange?: (cwd: string) => void
}

export default function TerminalPane({ sessionId, visible, pendingUpload, onCwdChange }: Props): React.ReactElement {
  const containerRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)

  useEffect(() => {
    if (!containerRef.current) return

    const term = new Terminal({
      theme: {
        background: '#1e1e2e',
        foreground: '#cdd6f4',
        cursor: '#f5e0dc',
        selectionBackground: '#45475a',
        black: '#45475a',
        red: '#f38ba8',
        green: '#a6e3a1',
        yellow: '#f9e2af',
        blue: '#89b4fa',
        magenta: '#f5c2e7',
        cyan: '#94e2d5',
        white: '#bac2de',
        brightBlack: '#585b70',
        brightRed: '#f38ba8',
        brightGreen: '#a6e3a1',
        brightYellow: '#f9e2af',
        brightBlue: '#89b4fa',
        brightMagenta: '#f5c2e7',
        brightCyan: '#94e2d5',
        brightWhite: '#a6adc8'
      },
      fontFamily: "'Cascadia Code', 'JetBrains Mono', 'Fira Code', monospace",
      fontSize: 13,
      lineHeight: 1.2,
      cursorBlink: true,
      allowProposedApi: true
    })

    const fit = new FitAddon()
    term.loadAddon(fit)
    term.loadAddon(new WebLinksAddon())
    term.open(containerRef.current)
    fit.fit()
    termRef.current = term
    fitRef.current = fit

    // OSC 7 파싱 (file://hostname/path)
    const osc7Re = /\x1b\]7;file:\/\/[^/]*(\/.+?)\x07/g

    // ZMODEM Sentry - 터미널 데이터 스트림 감시
    const sentry = new Sentry({
      to_terminal: (octets) => {
        const str = String.fromCharCode(...octets)
        let m: RegExpExecArray | null
        osc7Re.lastIndex = 0
        while ((m = osc7Re.exec(str)) !== null) {
          onCwdChange?.(m[1])
        }
        term.write(new Uint8Array(octets))
      },
      sender: (octets) => window.termAPI.sendInputBytes(sessionId, Array.from(octets)),
      on_retract: () => {},
      on_detect: async (detection) => {
        const zsession = await detection.confirm()

        if (zsession.type === 'receive') {
          // 서버가 sz 실행 → 파일 수신
          zsession.on('offer', async (transfer) => {
            const { name } = transfer.get_details()
            const payloads = await transfer.accept()
            const total = payloads.reduce((n, p) => n + p.length, 0)
            const buf = new Uint8Array(total)
            let offset = 0
            for (const p of payloads) { buf.set(p, offset); offset += p.length }
            await window.termAPI.saveFile(name, Array.from(buf))
          })
          await zsession.start()
          await zsession.close()
        } else {
          // 서버가 rz 실행 → 파일 송신
          const files = pendingUpload.current
          pendingUpload.current = null
          if (!files || files.length === 0) {
            zsession.abort()
            return
          }
          try {
            await Browser.send_files(zsession, files)
            await zsession.close()
          } catch {
            zsession.abort()
          }
        }
      }
    })

    term.onData((data) => window.termAPI.sendInput(sessionId, data))

    const offData = window.termAPI.onData(({ id, data }) => {
      if (id === sessionId) sentry.consume(Array.from(data))
    })

    const ro = new ResizeObserver(() => {
      fit.fit()
      const { cols, rows } = term
      window.termAPI.resize(sessionId, cols, rows)
    })
    ro.observe(containerRef.current)

    return () => {
      offData()
      ro.disconnect()
      term.dispose()
    }
  }, [sessionId])

  useEffect(() => {
    if (visible) {
      setTimeout(() => {
        fitRef.current?.fit()
        if (termRef.current) {
          const { cols, rows } = termRef.current
          window.termAPI.resize(sessionId, cols, rows)
        }
      }, 50)
    }
  }, [visible, sessionId])

  return (
    <div
      className={styles.pane}
      style={{ display: visible ? 'flex' : 'none' }}
      ref={containerRef}
    />
  )
}
