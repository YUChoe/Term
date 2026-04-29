import React from 'react'
import type { TabInfo } from '../App'
import styles from './TabBar.module.css'

interface Props {
  tabs: TabInfo[]
  activeId: string | null
  onSelect: (id: string) => void
  onClose: (id: string) => void
  onNew: () => void
}

export default function TabBar({ tabs, activeId, onSelect, onClose, onNew }: Props): React.ReactElement {
  return (
    <div className={styles.bar}>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className={`${styles.tab} ${tab.id === activeId ? styles.active : ''} ${styles[tab.status]}`}
          onClick={() => onSelect(tab.id)}
        >
          <span className={styles.label}>{tab.label}</span>
          <button
            className={styles.closeBtn}
            onClick={(e) => {
              e.stopPropagation()
              onClose(tab.id)
            }}
          >
            ×
          </button>
        </div>
      ))}
      <button className={styles.newTab} onClick={onNew} title="새 연결">
        +
      </button>
    </div>
  )
}
