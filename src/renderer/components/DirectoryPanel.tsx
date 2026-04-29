import React, { useEffect, useState, useCallback, useRef } from 'react'
import type { FileEntry } from '../env.d'
import styles from './DirectoryPanel.module.css'

interface Props {
  sessionId: string
  cwd: string
  szrzAvailable: boolean
  onUpload: (files: FileList) => void
}

export default function DirectoryPanel({ sessionId, cwd, szrzAvailable, onUpload }: Props): React.ReactElement {
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; entry: FileEntry } | null>(null)

  const refresh = useCallback(async () => {
    if (!cwd) return
    setLoading(true)
    try {
      const result = await window.termAPI.listDirectory(sessionId, cwd)
      setEntries(result)
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [sessionId, cwd])

  useEffect(() => { refresh() }, [refresh])

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    if (szrzAvailable && e.dataTransfer.files.length > 0) onUpload(e.dataTransfer.files)
  }

  const handleContextMenu = (e: React.MouseEvent, entry: FileEntry) => {
    e.preventDefault()
    if (entry.type !== 'f' || !szrzAvailable) return
    setContextMenu({ x: e.clientX, y: e.clientY, entry })
  }

  const handleDownload = (entry: FileEntry) => {
    setContextMenu(null)
    window.termAPI.sendInput(sessionId, `sz -e "${cwd}/${entry.name}"\r`)
  }

  return (
    <div className={styles.panel} onClick={() => setContextMenu(null)}>
      <div className={styles.header}>
        <span className={styles.cwd} title={cwd}>{cwd || '…'}</span>
        <button
          className={`${styles.refreshBtn} ${loading ? styles.spinning : ''}`}
          onClick={refresh}
          title="새로고침"
        >↻</button>
      </div>

      <div
        className={`${styles.list} ${dragOver ? styles.dragOver : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        {entries.length === 0 && !loading && (
          <div className={styles.empty}>비어있음</div>
        )}
        {entries.map((entry) => (
          <div
            key={entry.name}
            className={`${styles.entry} ${styles[entry.type]}`}
            onContextMenu={(e) => handleContextMenu(e, entry)}
            title={`${entry.permissions}  ${entry.name}`}
          >
            <span className={styles.icon}>
              {entry.type === 'd' ? '📁' : entry.type === 'l' ? '🔗' : '📄'}
            </span>
            <span className={styles.name}>{entry.name}</span>
          </div>
        ))}
        {dragOver && (
          <div className={styles.dropHint}>파일을 여기에 놓으면 rz 업로드</div>
        )}
      </div>

      {contextMenu && (
        <div
          className={styles.contextMenu}
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
        >
          <button onClick={() => handleDownload(contextMenu.entry)}>
            다운로드 (sz)
          </button>
        </div>
      )}
    </div>
  )
}
