import React, { useState } from 'react'
import styles from './ConnectDialog.module.css'

interface ConnectConfig {
  type: 'ssh' | 'telnet'
  host: string
  port: number
  username?: string
  password?: string
  privateKey?: string
}

interface Props {
  onConnect: (config: ConnectConfig) => void
  onCancel: () => void
}

export default function ConnectDialog({ onConnect, onCancel }: Props): React.ReactElement {
  const [type, setType] = useState<'ssh' | 'telnet'>('ssh')
  const [host, setHost] = useState('')
  const [port, setPort] = useState(22)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [privateKey, setPrivateKey] = useState('')
  const [authMode, setAuthMode] = useState<'password' | 'key'>('password')

  const handleTypeChange = (t: 'ssh' | 'telnet') => {
    setType(t)
    setPort(t === 'ssh' ? 22 : 23)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!host.trim()) return
    const config: ConnectConfig = { type, host: host.trim(), port }
    if (type === 'ssh') {
      config.username = username
      if (authMode === 'password') config.password = password
      else config.privateKey = privateKey
    }
    onConnect(config)
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.dialog}>
        <div className={styles.header}>
          <span>새 연결</span>
          <button onClick={onCancel}>×</button>
        </div>
        <form className={styles.body} onSubmit={handleSubmit}>
          <div className={styles.typeTabs}>
            <button
              type="button"
              className={type === 'ssh' ? styles.typeActive : ''}
              onClick={() => handleTypeChange('ssh')}
            >
              SSH
            </button>
            <button
              type="button"
              className={type === 'telnet' ? styles.typeActive : ''}
              onClick={() => handleTypeChange('telnet')}
            >
              Telnet
            </button>
          </div>

          <label>
            <span>호스트</span>
            <input
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder="hostname or IP"
              autoFocus
            />
          </label>
          <label>
            <span>포트</span>
            <input
              type="number"
              value={port}
              onChange={(e) => setPort(Number(e.target.value))}
            />
          </label>

          {type === 'ssh' && (
            <>
              <label>
                <span>사용자명</span>
                <input value={username} onChange={(e) => setUsername(e.target.value)} />
              </label>
              <div className={styles.authToggle}>
                <button
                  type="button"
                  className={authMode === 'password' ? styles.typeActive : ''}
                  onClick={() => setAuthMode('password')}
                >
                  비밀번호
                </button>
                <button
                  type="button"
                  className={authMode === 'key' ? styles.typeActive : ''}
                  onClick={() => setAuthMode('key')}
                >
                  개인키
                </button>
              </div>
              {authMode === 'password' ? (
                <label>
                  <span>비밀번호</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
              ) : (
                <label>
                  <span>개인키 (PEM)</span>
                  <textarea
                    className={styles.keyArea}
                    value={privateKey}
                    onChange={(e) => setPrivateKey(e.target.value)}
                    placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                  />
                </label>
              )}
            </>
          )}

          <div className={styles.actions}>
            <button type="button" onClick={onCancel}>
              취소
            </button>
            <button type="submit" className={styles.connectBtn}>
              연결
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
