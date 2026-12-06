export type PendingIntake<T> = { requestId: string; input: T }

export function intakeStorageKey(userId: string, kind: 'uang' | 'beras') {
  return `zakat:intake:${userId}:${kind}`
}

export function readPendingIntake<T>(key: string): PendingIntake<T> | null {
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return null
    const value = JSON.parse(raw) as PendingIntake<T>
    return typeof value.requestId === 'string' && value.input && typeof value.input === 'object' ? value : null
  } catch { return null }
}

export function writePendingIntake<T>(key: string, value: PendingIntake<T> | null) {
  if (value) sessionStorage.setItem(key, JSON.stringify(value))
  else sessionStorage.removeItem(key)
}
