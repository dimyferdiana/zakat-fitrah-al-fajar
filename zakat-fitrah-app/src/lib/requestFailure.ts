/** SQL errors indicate the transaction rolled back. Network/gateway failures may follow a commit. */
export function isDefinitiveFailure(error: unknown): boolean {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : ''
  return /^(22|23|42|P0001)/.test(code)
}
