import { app, safeStorage } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { v4 as uuidv4 } from 'uuid'

export interface Profile {
  id: string
  name: string
  type: 'ssh' | 'telnet'
  host: string
  port: number
  username?: string
  encryptedPassword?: string
  privateKey?: string
}

export interface ProfileWithPassword extends Omit<Profile, 'encryptedPassword'> {
  password?: string
}

const profilesPath = () => join(app.getPath('userData'), 'profiles.json')

function loadRaw(): Profile[] {
  try {
    if (!existsSync(profilesPath())) return []
    return JSON.parse(readFileSync(profilesPath(), 'utf-8'))
  } catch {
    return []
  }
}

function saveRaw(profiles: Profile[]): void {
  writeFileSync(profilesPath(), JSON.stringify(profiles, null, 2), 'utf-8')
}

export function listProfiles(): Omit<Profile, 'encryptedPassword'>[] {
  return loadRaw().map(({ encryptedPassword: _, ...rest }) => rest)
}

export function saveProfile(data: ProfileWithPassword): Profile {
  const profiles = loadRaw()
  const idx = profiles.findIndex((p) => p.id === data.id)

  let encryptedPassword: string | undefined
  if (data.password && safeStorage.isEncryptionAvailable()) {
    encryptedPassword = safeStorage.encryptString(data.password).toString('base64')
  }

  const profile: Profile = {
    id: data.id || uuidv4(),
    name: data.name,
    type: data.type,
    host: data.host,
    port: data.port,
    username: data.username,
    encryptedPassword,
    privateKey: data.privateKey
  }

  if (idx >= 0) profiles[idx] = profile
  else profiles.push(profile)

  saveRaw(profiles)
  return profile
}

export function deleteProfile(id: string): void {
  saveRaw(loadRaw().filter((p) => p.id !== id))
}

export function getPassword(id: string): string | undefined {
  const profile = loadRaw().find((p) => p.id === id)
  if (!profile?.encryptedPassword) return undefined
  if (!safeStorage.isEncryptionAvailable()) return undefined
  try {
    return safeStorage.decryptString(Buffer.from(profile.encryptedPassword, 'base64'))
  } catch {
    return undefined
  }
}
