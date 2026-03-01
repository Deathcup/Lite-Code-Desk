export function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').toLowerCase()
}

export function samePath(left: string, right: string): boolean {
  return normalizePath(left) === normalizePath(right)
}
