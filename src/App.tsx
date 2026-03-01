import { listen } from '@tauri-apps/api/event'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  closeTerminal,
  listDirectory,
  pickWorkspace,
  readFile,
  setWorkspace,
  startTerminal,
  writeFile,
} from './api'
import { EditorPane } from './components/EditorPane'
import { FileTree } from './components/FileTree'
import { SettingsPage } from './components/SettingsPage'
import { TerminalPane } from './components/TerminalPane'
import type { DiagnosticsMode, TreeNode, WorkspaceEventPayload } from './types'
import { samePath } from './utils/path'
import './App.css'

const SETTINGS_STORAGE_KEY = 'lite-code-desk:diagnostics-mode'

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

async function buildTreeRecursive(path: string, expanded: Set<string>): Promise<TreeNode[]> {
  const entries = await listDirectory(path)
  const nodes: TreeNode[] = []

  for (const entry of entries) {
    if (entry.isDir && expanded.has(entry.path)) {
      const children = await buildTreeRecursive(entry.path, expanded)
      nodes.push({ ...entry, children })
      continue
    }
    nodes.push({ ...entry })
  }

  return nodes
}

function App() {
  const [workspacePath, setWorkspacePath] = useState<string | null>(null)
  const workspaceRef = useRef<string | null>(null)

  const [treeNodes, setTreeNodes] = useState<TreeNode[]>([])
  const [treeLoading, setTreeLoading] = useState(false)
  const [expandedFolders, setExpandedFolders] = useState<string[]>([])
  const expandedFoldersRef = useRef<Set<string>>(new Set())

  const [activeFilePath, setActiveFilePath] = useState<string | null>(null)
  const activeFilePathRef = useRef<string | null>(null)
  const [editorContent, setEditorContent] = useState('')
  const [diskContent, setDiskContent] = useState('')
  const diskContentRef = useRef('')
  const [dirty, setDirty] = useState(false)
  const dirtyRef = useRef(false)
  const [conflictPending, setConflictPending] = useState(false)

  const [terminalSessionId, setTerminalSessionId] = useState<number | null>(null)
  const terminalSessionIdRef = useRef<number | null>(null)

  const [statusText, setStatusText] = useState('请选择一个工作区目录开始')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [leftWidth, setLeftWidth] = useState(280)
  const [rightWidth, setRightWidth] = useState(420)
  const [dragging, setDragging] = useState<'left' | 'right' | null>(null)
  const [terminalCollapsed, setTerminalCollapsed] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [diagnosticsMode, setDiagnosticsMode] = useState<DiagnosticsMode>(() => {
    const saved = window.localStorage.getItem(SETTINGS_STORAGE_KEY)
    return saved === 'strict' ? 'strict' : 'lightweight'
  })

  const refreshTimerRef = useRef<number | null>(null)

  useEffect(() => {
    workspaceRef.current = workspacePath
  }, [workspacePath])

  useEffect(() => {
    activeFilePathRef.current = activeFilePath
  }, [activeFilePath])

  useEffect(() => {
    diskContentRef.current = diskContent
  }, [diskContent])

  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])

  useEffect(() => {
    terminalSessionIdRef.current = terminalSessionId
  }, [terminalSessionId])

  useEffect(() => {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, diagnosticsMode)
  }, [diagnosticsMode])

  const loadTree = useCallback(async (workspace: string, expanded: Set<string>) => {
    setTreeLoading(true)
    try {
      const nodes = await buildTreeRecursive(workspace, expanded)
      setTreeNodes(nodes)
    } finally {
      setTreeLoading(false)
    }
  }, [])

  const scheduleTreeRefresh = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current)
    }

    refreshTimerRef.current = window.setTimeout(() => {
      const currentWorkspace = workspaceRef.current
      if (!currentWorkspace) {
        return
      }
      void loadTree(currentWorkspace, new Set(expandedFoldersRef.current))
    }, 160)
  }, [loadTree])

  const reloadActiveFileFromDisk = useCallback(async () => {
    const currentFile = activeFilePathRef.current
    if (!currentFile) {
      return
    }
    const content = await readFile(currentFile)
    setEditorContent(content)
    setDiskContent(content)
    setDirty(false)
    setConflictPending(false)
  }, [])

  const openFile = useCallback(async (path: string) => {
    try {
      const content = await readFile(path)
      setActiveFilePath(path)
      setEditorContent(content)
      setDiskContent(content)
      setDirty(false)
      setConflictPending(false)
      setSettingsOpen(false)
      setStatusText(`已打开 ${path}`)
      setErrorMessage(null)
    } catch (error) {
      setErrorMessage(toErrorMessage(error))
    }
  }, [])

  const saveCurrentFile = useCallback(async () => {
    const currentFile = activeFilePathRef.current
    if (!currentFile) {
      return
    }

    try {
      await writeFile(currentFile, editorContent)
      setDiskContent(editorContent)
      setDirty(false)
      setConflictPending(false)
      setStatusText(`已保存 ${currentFile}`)
      setErrorMessage(null)
    } catch (error) {
      setErrorMessage(toErrorMessage(error))
    }
  }, [editorContent])

  const pickAndOpenWorkspace = useCallback(async () => {
    try {
      const picked = await pickWorkspace()
      if (!picked) {
        return
      }

      await setWorkspace(picked)
      workspaceRef.current = picked
      setWorkspacePath(picked)

      const resetExpanded = new Set<string>()
      expandedFoldersRef.current = resetExpanded
      setExpandedFolders([])

      setActiveFilePath(null)
      setEditorContent('')
      setDiskContent('')
      setDirty(false)
      setConflictPending(false)
      setSettingsOpen(false)
      setErrorMessage(null)

      await loadTree(picked, resetExpanded)

      const previousSession = terminalSessionIdRef.current
      if (previousSession !== null) {
        await closeTerminal(previousSession).catch(() => {})
      }
      const session = await startTerminal(picked)
      setTerminalSessionId(session)

      setStatusText(`工作区已切换到 ${picked}`)
    } catch (error) {
      setErrorMessage(toErrorMessage(error))
    }
  }, [loadTree])

  const handleEditorChange = useCallback((value: string) => {
    setEditorContent(value)
    const isDirty = value !== diskContentRef.current
    setDirty(isDirty)
  }, [])

  const toggleFolder = useCallback(
    (path: string) => {
      const next = new Set(expandedFoldersRef.current)
      if (next.has(path)) {
        next.delete(path)
      } else {
        next.add(path)
      }
      expandedFoldersRef.current = next
      setExpandedFolders(Array.from(next))

      const currentWorkspace = workspaceRef.current
      if (currentWorkspace) {
        void loadTree(currentWorkspace, next).catch((error: unknown) => {
          setErrorMessage(toErrorMessage(error))
        })
      }
    },
    [loadTree],
  )

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void saveCurrentFile()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [saveCurrentFile])

  useEffect(() => {
    if (!workspacePath) {
      return
    }

    let unlisten: (() => void) | null = null
    let cancelled = false

    const installListener = async () => {
      const off = await listen<WorkspaceEventPayload>('workspace-event', (event) => {
        scheduleTreeRefresh()

        const opened = activeFilePathRef.current
        if (!opened || !samePath(opened, event.payload.path)) {
          return
        }

        if (dirtyRef.current) {
          setConflictPending(true)
          setStatusText('检测到外部修改，请决定保留本地或加载磁盘版本')
          return
        }

        void reloadActiveFileFromDisk().catch((error: unknown) => {
          setErrorMessage(toErrorMessage(error))
        })
      })

      if (cancelled) {
        off()
      } else {
        unlisten = off
      }
    }

    void installListener()

    return () => {
      cancelled = true
      if (unlisten) {
        unlisten()
      }
    }
  }, [workspacePath, reloadActiveFileFromDisk, scheduleTreeRefresh])

  useEffect(() => {
    if (!dragging) {
      return
    }

    const onMouseMove = (event: MouseEvent) => {
      if (dragging === 'left') {
        setLeftWidth(clamp(event.clientX, 220, 620))
        return
      }

      if (!terminalCollapsed) {
        const nextRight = window.innerWidth - event.clientX
        setRightWidth(clamp(nextRight, 300, 820))
      }
    }

    const onMouseUp = () => {
      setDragging(null)
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [dragging, terminalCollapsed])

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current)
      }
      const sessionId = terminalSessionIdRef.current
      if (sessionId !== null) {
        void closeTerminal(sessionId).catch(() => {})
      }
    }
  }, [])

  const expandedPathSet = useMemo(() => new Set(expandedFolders), [expandedFolders])

  const keepLocalChanges = useCallback(() => {
    setConflictPending(false)
    setStatusText('已保留本地未保存内容')
  }, [])

  const reloadFromDisk = useCallback(() => {
    setConflictPending(false)
    void reloadActiveFileFromDisk().catch((error: unknown) => {
      setErrorMessage(toErrorMessage(error))
    })
  }, [reloadActiveFileFromDisk])

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>LiteCode Desk</h1>
          <p className="workspace-line">{workspacePath ?? '未选择工作区'}</p>
        </div>
        <div className="header-actions">
          <button type="button" className="primary-button" onClick={() => void pickAndOpenWorkspace()}>
            打开工作区
          </button>
          <button type="button" onClick={() => setTerminalCollapsed((value) => !value)}>
            {terminalCollapsed ? '展开终端' : '折叠终端'}
          </button>
          <button type="button" onClick={() => void saveCurrentFile()} disabled={!activeFilePath || !dirty}>
            保存 (Ctrl+S)
          </button>
        </div>
      </header>

      {errorMessage ? <div className="global-error">{errorMessage}</div> : null}

      <div className="status-strip">{statusText}</div>

      <main className="workspace-layout">
        <aside className="panel tree-panel" style={{ width: leftWidth }}>
          <div className="panel-title">文件树</div>
          {!workspacePath ? (
            <div className="panel-empty">请选择工作区目录</div>
          ) : treeLoading ? (
            <div className="panel-empty">正在加载...</div>
          ) : (
            <FileTree
              nodes={treeNodes}
              activeFilePath={activeFilePath}
              expandedPaths={expandedPathSet}
              onOpenFile={openFile}
              onToggleFolder={toggleFolder}
            />
          )}
        </aside>

        <div className="resize-handle" onMouseDown={() => setDragging('left')} />

        <section className="panel editor-panel">
          {settingsOpen ? (
            <SettingsPage
              diagnosticsMode={diagnosticsMode}
              onBackToEditor={() => setSettingsOpen(false)}
              onDiagnosticsModeChange={(mode) => setDiagnosticsMode(mode)}
            />
          ) : (
            <EditorPane
              conflictVisible={conflictPending}
              diagnosticsMode={diagnosticsMode}
              dirty={dirty}
              filePath={activeFilePath}
              onChange={handleEditorChange}
              onKeepLocal={keepLocalChanges}
              onOpenSettings={() => setSettingsOpen(true)}
              onReloadFromDisk={reloadFromDisk}
              value={editorContent}
            />
          )}
        </section>

        {!terminalCollapsed ? <div className="resize-handle" onMouseDown={() => setDragging('right')} /> : null}

        <aside
          className={`panel terminal-panel ${terminalCollapsed ? 'terminal-panel-collapsed' : ''}`}
          style={{ width: terminalCollapsed ? 48 : rightWidth }}
        >
          {terminalCollapsed ? (
            <button type="button" className="terminal-expand-button" onClick={() => setTerminalCollapsed(false)}>
              终端
            </button>
          ) : (
            <>
              <div className="panel-title panel-title-inline">
                <span>CMD</span>
                <button type="button" onClick={() => setTerminalCollapsed(true)}>
                  收起
                </button>
              </div>
              <TerminalPane sessionId={terminalSessionId} workspacePath={workspacePath} />
            </>
          )}
        </aside>
      </main>
    </div>
  )
}

export default App
