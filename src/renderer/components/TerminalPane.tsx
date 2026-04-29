import React, { useEffect, useRef } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import '@xterm/xterm/css/xterm.css'
import styles from './TerminalPane.module.css'

interface Props {
  sessionId: string
  visible: boolean
}

export default function TerminalPane({ sessionId, visible }: Props): React.ReactElement {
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
    const links = new WebLinksAddon()
    term.loadAddon(fit)
    term.loadAddon(links)
    term.open(containerRef.current)
    fit.fit()

    termRef.current = term
    fitRef.current = fit

    term.onData((data) => window.termAPI.sendInput(sessionId, data))

    const offData = window.termAPI.onData(({ id, data }) => {
      if (id === sessionId) term.write(data)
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

  // fit when tab becomes visible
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
