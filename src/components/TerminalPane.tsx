import { listen } from '@tauri-apps/api/event'
import { useEffect, useRef } from 'react'
import { Terminal } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'
import { terminalResize, terminalWrite } from '../api'
import type { TerminalExitPayload, TerminalOutputPayload } from '../types'
import 'xterm/css/xterm.css'

interface TerminalPaneProps {
  sessionId: number | null
  workspacePath: string | null
}

export function TerminalPane({ sessionId, workspacePath }: TerminalPaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!containerRef.current) {
      return
    }

    const terminal = new Terminal({
      cursorBlink: true,
      convertEol: true,
      fontFamily: '"JetBrains Mono", "Consolas", monospace',
      fontSize: 13,
      lineHeight: 1.24,
      scrollback: 50000,
      theme: {
        background: '#f7fafc',
        foreground: '#1f2937',
        cursor: '#0f766e',
        selectionBackground: '#c8ddf9',
      },
    })

    const fitAddon = new FitAddon()
    terminal.loadAddon(fitAddon)
    terminal.open(containerRef.current)
    terminal.focus()

    let unlistenOutput: (() => void) | null = null
    let unlistenExit: (() => void) | null = null

    const syncResize = async () => {
      if (sessionId === null || terminal.cols === 0 || terminal.rows === 0) {
        return
      }
      await terminalResize(sessionId, terminal.cols, terminal.rows).catch(() => {})
    }

    const dataDisposable = terminal.onData((data) => {
      if (sessionId === null) {
        return
      }
      void terminalWrite(sessionId, data).catch(() => {})
    })

    const observer = new ResizeObserver(() => {
      fitAddon.fit()
      void syncResize()
    })
    observer.observe(containerRef.current)

    const attachListeners = async () => {
      if (sessionId === null) {
        terminal.writeln(workspacePath ? '终端会话尚未建立' : '请选择工作区后启动终端')
        return
      }

      unlistenOutput = await listen<TerminalOutputPayload>(`terminal-output-${sessionId}`, (event) => {
        terminal.write(event.payload.data)
      })

      unlistenExit = await listen<TerminalExitPayload>(`terminal-exit-${sessionId}`, (event) => {
        terminal.writeln(`\r\n[CMD 退出，状态码: ${event.payload.exitCode}]`)
      })

      fitAddon.fit()
      await syncResize()
    }

    void attachListeners()

    return () => {
      dataDisposable.dispose()
      observer.disconnect()
      if (unlistenOutput) {
        unlistenOutput()
      }
      if (unlistenExit) {
        unlistenExit()
      }
      terminal.dispose()
    }
  }, [sessionId, workspacePath])

  return <div className="terminal-host" ref={containerRef} />
}
