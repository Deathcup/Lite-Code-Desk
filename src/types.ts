export interface DirectoryEntry {
  name: string
  path: string
  isDir: boolean
}

export interface TreeNode extends DirectoryEntry {
  children?: TreeNode[]
}

export type WorkspaceEventKind = 'create' | 'modify' | 'remove' | 'rename' | 'other'

export interface WorkspaceEventPayload {
  path: string
  kind: WorkspaceEventKind
}

export interface TerminalOutputPayload {
  sessionId: number
  data: string
}

export interface TerminalExitPayload {
  sessionId: number
  exitCode: number
}

export type DiagnosticsMode = 'lightweight' | 'strict'
