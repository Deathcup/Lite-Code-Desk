import { invoke } from '@tauri-apps/api/core'
import type { DirectoryEntry } from './types'

export function pickWorkspace(): Promise<string | null> {
  return invoke<string | null>('pick_workspace')
}

export function setWorkspace(path: string): Promise<string> {
  return invoke<string>('set_workspace', { path })
}

export function listDirectory(path: string): Promise<DirectoryEntry[]> {
  return invoke<DirectoryEntry[]>('list_directory', { path })
}

export function readFile(path: string): Promise<string> {
  return invoke<string>('read_file', { path })
}

export function writeFile(path: string, content: string): Promise<void> {
  return invoke<void>('write_file', { path, content })
}

export function startTerminal(workspacePath: string): Promise<number> {
  return invoke<number>('start_terminal', { workspacePath })
}

export function terminalWrite(sessionId: number, data: string): Promise<void> {
  return invoke<void>('terminal_write', { sessionId, data })
}

export function terminalResize(sessionId: number, cols: number, rows: number): Promise<void> {
  return invoke<void>('terminal_resize', { sessionId, cols, rows })
}

export function closeTerminal(sessionId: number): Promise<void> {
  return invoke<void>('terminal_close', { sessionId })
}
