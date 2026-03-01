import type { DiagnosticsMode } from '../types'

interface SettingsPageProps {
  diagnosticsMode: DiagnosticsMode
  onDiagnosticsModeChange: (mode: DiagnosticsMode) => void
  onBackToEditor: () => void
}

export function SettingsPage({
  diagnosticsMode,
  onDiagnosticsModeChange,
  onBackToEditor,
}: SettingsPageProps) {
  const strictEnabled = diagnosticsMode === 'strict'

  return (
    <div className="settings-page">
      <div className="settings-header">
        <div>
          <div className="settings-title">设置</div>
          <div className="settings-subtitle">编辑器诊断与显示行为</div>
        </div>
        <button type="button" onClick={onBackToEditor}>
          返回编辑
        </button>
      </div>

      <div className="settings-card">
        <div className="settings-row">
          <div>
            <div className="settings-item-title">严格诊断</div>
            <div className="settings-item-description">
              打开后启用 Monaco 内置支持语言的诊断（如 TS/JS/JSON/HTML/CSS）；关闭后仅保留语法高亮，不展示诊断报错。
            </div>
          </div>

          <button
            type="button"
            className={`settings-toggle ${strictEnabled ? 'settings-toggle-on' : ''}`}
            onClick={() => onDiagnosticsModeChange(strictEnabled ? 'lightweight' : 'strict')}
            aria-label="切换严格诊断"
          >
            <span className="settings-toggle-knob" />
          </button>
        </div>

        <div className="settings-row-meta">
          当前模式：{strictEnabled ? '严格模式（显示错误）' : '轻量模式（仅语法高亮）'}
        </div>
      </div>
    </div>
  )
}
