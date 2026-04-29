import React, { useState, useEffect } from 'react'
import type { Profile } from '../env.d'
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
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [selectedProfileId, setSelectedProfileId] = useState('')
  const [saveProfile, setSaveProfile] = useState(false)
  const [profileName, setProfileName] = useState('')

  const [type, setType] = useState<'ssh' | 'telnet'>('ssh')
  const [host, setHost] = useState('')
  const [port, setPort] = useState(22)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [privateKey, setPrivateKey] = useState('')
  const [authMode, setAuthMode] = useState<'password' | 'key'>('password')

  useEffect(() => {
    window.termAPI.listProfiles().then(setProfiles)
  }, [])

  const handleTypeChange = (t: 'ssh' | 'telnet') => {
    setType(t)
    setPort(t === 'ssh' ? 22 : 23)
  }

  const handleProfileSelect = async (id: string) => {
    setSelectedProfileId(id)
    const p = profiles.find((p) => p.id === id)
    if (!p) return
    setType(p.type)
    setHost(p.host)
    setPort(p.port)
    setUsername(p.username ?? '')
    setPrivateKey(p.privateKey ?? '')
    setProfileName(p.name)
    const pw = await window.termAPI.getPassword(p.id)
    setPassword(pw ?? '')
  }

  const handleDeleteProfile = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    await window.termAPI.deleteProfile(id)
    const updated = await window.termAPI.listProfiles()
    setProfiles(updated)
    if (selectedProfileId === id) setSelectedProfileId('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!host.trim()) return

    if (saveProfile && profileName.trim()) {
      await window.termAPI.saveProfile({
        id: selectedProfileId || undefined,
        name: profileName.trim(),
        type,
        host: host.trim(),
        port,
        username,
        password,
        privateKey
      })
    }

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
        <div className={styles.dialogBody}>
          {/* 좌측: 프로파일 목록 */}
          <div className={styles.profileList}>
            <div className={styles.profileListHeader}>프로파일</div>
            {profiles.length === 0 ? (
              <div className={styles.profileEmpty}>없음</div>
            ) : (
              profiles.map((p) => (
                <div
                  key={p.id}
                  className={`${styles.profileItem} ${selectedProfileId === p.id ? styles.profileItemActive : ''}`}
                  onClick={() => handleProfileSelect(p.id)}
                >
                  <span className={styles.profileItemName}>{p.name}</span>
                  <span className={styles.profileItemMeta}>{p.type.toUpperCase()} {p.host}</span>
                  <button
                    className={styles.profileItemDel}
                    onClick={(e) => handleDeleteProfile(p.id, e)}
                    title="삭제"
                  >×</button>
                </div>
              ))
            )}
          </div>

          {/* 우측: 접속 폼 */}
          <form className={styles.body} onSubmit={handleSubmit}>
            <div className={styles.typeTabs}>
              <button type="button" className={type === 'ssh' ? styles.typeActive : ''} onClick={() => handleTypeChange('ssh')}>SSH</button>
              <button type="button" className={type === 'telnet' ? styles.typeActive : ''} onClick={() => handleTypeChange('telnet')}>Telnet</button>
            </div>

            <label>
              <span>호스트</span>
              <input value={host} onChange={(e) => setHost(e.target.value)} placeholder="hostname or IP" autoFocus />
            </label>
            <label>
              <span>포트</span>
              <input type="number" value={port} onChange={(e) => setPort(Number(e.target.value))} />
            </label>

            {type === 'ssh' && (
              <>
                <label>
                  <span>사용자명</span>
                  <input value={username} onChange={(e) => setUsername(e.target.value)} />
                </label>
                <div className={styles.authToggle}>
                  <button type="button" className={authMode === 'password' ? styles.typeActive : ''} onClick={() => setAuthMode('password')}>비밀번호</button>
                  <button type="button" className={authMode === 'key' ? styles.typeActive : ''} onClick={() => setAuthMode('key')}>개인키</button>
                </div>
                {authMode === 'password' ? (
                  <label>
                    <span>비밀번호</span>
                    <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  </label>
                ) : (
                  <label>
                    <span>개인키 (PEM)</span>
                    <textarea className={styles.keyArea} value={privateKey} onChange={(e) => setPrivateKey(e.target.value)} placeholder="-----BEGIN OPENSSH PRIVATE KEY-----" />
                  </label>
                )}
              </>
            )}

            <div className={styles.saveRow}>
              <label className={styles.checkLabel}>
                <input type="checkbox" checked={saveProfile} onChange={(e) => setSaveProfile(e.target.checked)} />
                <span>프로파일로 저장</span>
              </label>
              {saveProfile && (
                <input
                  className={styles.profileNameInput}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="프로파일 이름"
                />
              )}
            </div>

            <div className={styles.actions}>
              <button type="button" onClick={onCancel}>취소</button>
              <button type="submit" className={styles.connectBtn}>연결</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
