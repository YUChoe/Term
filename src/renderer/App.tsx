import React, { useState, useEffect, useCallback } from 'react'
import TabBar from './components/TabBar'
import TerminalPane from './components/TerminalPane'
import ConnectDialog from './components/ConnectDialog'
import styles from './styles/App.module.css'

export interface TabInfo {
  id: string
  label: string
  sessionId: string
  status: 'connecting' | 'connected' | 'disconnected' | 'error'
}

export default function App(): React.ReactElement {
  const [tabs, setTabs] = useState<TabInfo[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [showConnect, setShowConnect] = useState(false)
  const [mcpPort, setMcpPort] = useState<number | null>(null)

  useEffect(() => {
    window.termAPI.getMcpPort().then(setMcpPort)

    const offStatus = window.termAPI.onStatus(({ id, status }) => {
      setTabs((prev) =>
        prev.map((t) => (t.sessionId === id ? { ...t, status: status as TabInfo['status'] } : t))
      )
    })
    return offStatus
  }, [])

  const handleConnect = useCallback(
    async (config: {
      type: 'ssh' | 'telnet'
      host: string
      port: number
      username?: string
      password?: string
      privateKey?: string
    }) => {
      setShowConnect(false)
      const sessionId = await window.termAPI.createSession(config)
      const tabId = `tab-${Date.now()}`
      const label = `${config.type.toUpperCase()} ${config.host}`
      setTabs((prev) => [...prev, { id: tabId, label, sessionId, status: 'connected' }])
      setActiveId(tabId)
    },
    []
  )

  const handleCloseTab = useCallback(
    (tabId: string) => {
      const tab = tabs.find((t) => t.id === tabId)
      if (tab) window.termAPI.closeSession(tab.sessionId)
      setTabs((prev) => prev.filter((t) => t.id !== tabId))
      setActiveId((prev) => {
        if (prev !== tabId) return prev
        const remaining = tabs.filter((t) => t.id !== tabId)
        return remaining.length > 0 ? remaining[remaining.length - 1].id : null
      })
    },
    [tabs]
  )

  const activeTab = tabs.find((t) => t.id === activeId)

  return (
    <div className={styles.root}>
      <TabBar
        tabs={tabs}
        activeId={activeId}
        onSelect={setActiveId}
        onClose={handleCloseTab}
        onNew={() => setShowConnect(true)}
      />
      <div className={styles.paneArea}>
        {tabs.map((tab) => (
          <TerminalPane
            key={tab.id}
            sessionId={tab.sessionId}
            visible={tab.id === activeId}
          />
        ))}
        {tabs.length === 0 && (
          <div className={styles.empty}>
            <p>연결이 없습니다.</p>
            <button className={styles.newBtn} onClick={() => setShowConnect(true)}>
              + 새 연결
            </button>
          </div>
        )}
      </div>
      <div className={styles.statusBar}>
        <span>MCP: 127.0.0.1:{mcpPort ?? '…'}</span>
        {activeTab && (
          <span className={styles[activeTab.status]}>
            {activeTab.status === 'connected' ? '● 연결됨' : '○ 끊김'}
          </span>
        )}
      </div>
      {showConnect && (
        <ConnectDialog onConnect={handleConnect} onCancel={() => setShowConnect(false)} />
      )}
    </div>
  )
}
