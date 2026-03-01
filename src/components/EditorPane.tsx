import Editor, { type Monaco } from '@monaco-editor/react'
import type { DiagnosticsMode } from '../types'

interface EditorPaneProps {
  filePath: string | null
  value: string
  dirty: boolean
  conflictVisible: boolean
  diagnosticsMode: DiagnosticsMode
  onChange: (value: string) => void
  onKeepLocal: () => void
  onReloadFromDisk: () => void
  onOpenSettings: () => void
}

function basename(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

function languageByPath(path: string): string {
  const extension = path.split('.').pop()?.toLowerCase() ?? ''
  switch (extension) {
    case 'ts':
    case 'tsx':
      return 'typescript'
    case 'js':
    case 'jsx':
      return 'javascript'
    case 'json':
      return 'json'
    case 'md':
      return 'markdown'
    default:
      return 'plaintext'
  }
}

function configureMonaco(monaco: Monaco, diagnosticsMode: DiagnosticsMode): void {
  const lightweight = diagnosticsMode === 'lightweight'

  monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: lightweight,
    noSyntaxValidation: lightweight,
    noSuggestionDiagnostics: lightweight,
  })

  monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: lightweight,
    noSyntaxValidation: lightweight,
    noSuggestionDiagnostics: lightweight,
  })

  monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
    allowNonTsExtensions: true,
    jsx: monaco.languages.typescript.JsxEmit.ReactJSX,
    module: monaco.languages.typescript.ModuleKind.ESNext,
    moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
    target: monaco.languages.typescript.ScriptTarget.ES2022,
  })

  monaco.languages.typescript.javascriptDefaults.setCompilerOptions({
    allowNonTsExtensions: true,
    checkJs: true,
    jsx: monaco.languages.typescript.JsxEmit.ReactJSX,
    module: monaco.languages.typescript.ModuleKind.ESNext,
    moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
    target: monaco.languages.typescript.ScriptTarget.ES2022,
  })

  monaco.languages.json.jsonDefaults.setDiagnosticsOptions({
    validate: !lightweight,
  })

  monaco.languages.html.htmlDefaults.setOptions({
    validate: !lightweight,
  })

  monaco.languages.css.cssDefaults.setOptions({
    validate: !lightweight,
  })

  monaco.languages.css.scssDefaults.setOptions({
    validate: !lightweight,
  })

  monaco.languages.css.lessDefaults.setOptions({
    validate: !lightweight,
  })
}

export function EditorPane({
  filePath,
  value,
  dirty,
  conflictVisible,
  diagnosticsMode,
  onChange,
  onKeepLocal,
  onReloadFromDisk,
  onOpenSettings,
}: EditorPaneProps) {
  if (!filePath) {
    return <div className="panel-empty">请从左侧文件树打开一个文件</div>
  }

  return (
    <div className="editor-root">
      <div className="editor-header">
        <div>
          <div className="editor-name">{basename(filePath)}</div>
          <div className="editor-path">{filePath}</div>
        </div>
        <div className="editor-header-actions">
          <div className={`editor-status ${dirty ? 'editor-status-dirty' : 'editor-status-saved'}`}>
            {dirty ? '未保存' : '已保存'}
          </div>
          <button type="button" className="editor-settings-button" onClick={onOpenSettings} title="设置">
            <svg className="settings-gear-icon" viewBox="0 0 24 24" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="18" x2="20" y2="18" />
              <circle cx="8" cy="6" r="1.8" />
              <circle cx="15" cy="12" r="1.8" />
              <circle cx="11" cy="18" r="1.8" />
            </svg>
          </button>
        </div>
      </div>

      {conflictVisible ? (
        <div className="conflict-banner">
          <span>当前文件已被终端外部修改</span>
          <div className="conflict-actions">
            <button type="button" onClick={onKeepLocal}>
              保留本地
            </button>
            <button type="button" className="primary-button" onClick={onReloadFromDisk}>
              加载磁盘覆盖
            </button>
          </div>
        </div>
      ) : null}

      <div className="editor-body">
        <Editor
          beforeMount={(monaco) => configureMonaco(monaco, diagnosticsMode)}
          key={`${filePath}-${diagnosticsMode}`}
          language={languageByPath(filePath)}
          onChange={(nextValue) => onChange(nextValue ?? '')}
          options={{
            automaticLayout: true,
            fontSize: 14,
            lineNumbers: 'on',
            minimap: { enabled: false },
            padding: { top: 14, bottom: 14 },
            renderValidationDecorations: diagnosticsMode === 'lightweight' ? 'off' : 'on',
            smoothScrolling: true,
            tabSize: 2,
            wordWrap: 'on',
          }}
          path={filePath}
          theme="vs"
          value={value}
        />
      </div>
    </div>
  )
}
