import React, { useState, useEffect, useCallback, useRef } from 'react'
import TabBar from './components/TabBar'
import TerminalPane from './components/TerminalPane'
import ConnectDialog from './components/ConnectDialog'
import DirectoryPanel from './components/DirectoryPanel'
import styles from './styles/App.module.css'

export interface TabInfo {
  id: string
  label: string
  sessionId: string
  sessionType: 'ssh' | 'telnet'
  status: 'connecting' | 'connected' | 'disconnected' | 'error'
  szrzAvailable: boolean
}

export default function App(): React.ReactElement {
  const [tabs, setTabs] = useState<TabInfo[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [showConnect, setShowConnect] = useState(false)
  const [mcpPort, setMcpPort] = useState<number | null>(null)
  const [panelWidth, setPanelWidth] = useState(200)
  const [panelCollapsed, setPanelCollapsed] = useState(false)
  const resizingRef = useRef(false)

  // 세션별 현재 디렉토리 (OSC 7로 갱신)
  const [sessionCwds, setSessionCwds] = useState<Map<string, string>>(new Map())

  // 탭별 pendingUpload ref (ZMODEM 업로드 대기 파일)
  const pendingUploads = useRef<Map<string, React.MutableRefObject<FileList | null>>>(new Map())

  const getOrCreateUploadRef = (tabId: string) => {
    if (!pendingUploads.current.has(tabId)) {
      pendingUploads.current.set(tabId, { current: null })
    }
    return pendingUploads.current.get(tabId)!
  }

  useEffect(() => {
    window.termAPI.getMcpPort().then(setMcpPort)

    const offStatus = window.termAPI.onStatus(({ id, status, szrzAvailable }) => {
      setTabs((prev) =>
        prev.map((t) =>
          t.sessionId === id
            ? {
                ...t,
                status: status as TabInfo['status'],
                szrzAvailable: szrzAvailable ?? t.szrzAvailable
              }
            : t
        )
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
      setTabs((prev) => [
        ...prev,
        {
          id: tabId,
          label: `${config.type.toUpperCase()} ${config.host}`,
          sessionId,
          sessionType: config.type,
          status: 'connected',
          szrzAvailable: false
        }
      ])
      setActiveId(tabId)
    },
    []
  )

  const handleCloseTab = useCallback(
    (tabId: string) => {
      const tab = tabs.find((t) => t.id === tabId)
      if (tab) window.termAPI.closeSession(tab.sessionId)
      pendingUploads.current.delete(tabId)
      setTabs((prev) => prev.filter((t) => t.id !== tabId))
      setActiveId((prev) => {
        if (prev !== tabId) return prev
        const remaining = tabs.filter((t) => t.id !== tabId)
        return remaining.length > 0 ? remaining[remaining.length - 1].id : null
      })
    },
    [tabs]
  )

  const handleCwdChange = useCallback((sessionId: string, cwd: string) => {
    setSessionCwds((prev) => new Map(prev).set(sessionId, cwd))
  }, [])

  const handleUpload = useCallback((tabId: string, files: FileList) => {
    const ref = getOrCreateUploadRef(tabId)
    ref.current = files
    const tab = tabs.find((t) => t.id === tabId)
    if (!tab) return
    // PTY 현재 디렉토리 그대로 rz 실행 (cd 없음)
    window.termAPI.sendInput(tab.sessionId, 'rz -e\r')
  }, [tabs])

  // 리사이즈 드래그
  const handleResizeStart = (e: React.MouseEvent) => {
    resizingRef.current = true
    const startX = e.clientX
    const startW = panelWidth

    const onMove = (ev: MouseEvent) => {
      if (!resizingRef.current) return
      const w = Math.max(140, Math.min(400, startW + ev.clientX - startX))
      setPanelWidth(w)
    }
    const onUp = () => {
      resizingRef.current = false
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const activeTab = tabs.find((t) => t.id === activeId)
  const showPanel =
    !panelCollapsed && activeTab?.sessionType === 'ssh' && activeTab?.status === 'connected'

  return (
    <div className={styles.root}>
      <TabBar
        tabs={tabs}
        activeId={activeId}
        onSelect={setActiveId}
        onClose={handleCloseTab}
        onNew={() => setShowConnect(true)}
      />
      <div className={styles.workspace}>
        {showPanel && activeTab && (
          <>
            <div className={styles.dirPanel} style={{ width: panelWidth }}>
              <DirectoryPanel
                sessionId={activeTab.sessionId}
                cwd={sessionCwds.get(activeTab.sessionId) ?? ''}
                szrzAvailable={activeTab.szrzAvailable}
                onUpload={(files) => handleUpload(activeTab.id, files)}
              />
              {!activeTab.szrzAvailable && (
                <div className={styles.szrzHint}>sz/rz 미설치</div>
              )}
            </div>
            <div className={styles.resizer} onMouseDown={handleResizeStart} />
          </>
        )}
        <div className={styles.paneArea}>
          {/* 패널 토글 버튼 - SSH 세션일 때만 표시 */}
          {activeTab?.sessionType === 'ssh' && activeTab?.status === 'connected' && (
            <button
              className={styles.panelToggle}
              onClick={() => setPanelCollapsed((v) => !v)}
              title={panelCollapsed ? '디렉토리 패널 열기' : '디렉토리 패널 닫기'}
            >
              {panelCollapsed ? '›' : '‹'}
            </button>
          )}
          {tabs.map((tab) => (
            <TerminalPane
              key={tab.id}
              sessionId={tab.sessionId}
              visible={tab.id === activeId}
              pendingUpload={getOrCreateUploadRef(tab.id)}
              onCwdChange={(cwd) => handleCwdChange(tab.sessionId, cwd)}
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
