import type { TreeNode } from '../types'
import { samePath } from '../utils/path'

interface FileTreeProps {
  nodes: TreeNode[]
  activeFilePath: string | null
  expandedPaths: Set<string>
  onToggleFolder: (path: string) => void
  onOpenFile: (path: string) => void
}

interface TreeItemProps {
  node: TreeNode
  depth: number
  activeFilePath: string | null
  expandedPaths: Set<string>
  onToggleFolder: (path: string) => void
  onOpenFile: (path: string) => void
}

function fileBadge(name: string): { label: string; tone: string } {
  const extension = name.split('.').pop()?.toLowerCase() ?? ''
  switch (extension) {
    case 'ts':
    case 'tsx':
      return { label: 'TS', tone: 'ts' }
    case 'js':
    case 'jsx':
      return { label: 'JS', tone: 'js' }
    case 'json':
      return { label: 'JSON', tone: 'json' }
    case 'md':
      return { label: 'MD', tone: 'md' }
    case 'css':
    case 'scss':
    case 'less':
      return { label: 'CSS', tone: 'css' }
    case 'html':
    case 'htm':
      return { label: 'HTML', tone: 'html' }
    case 'yaml':
    case 'yml':
      return { label: 'YML', tone: 'yaml' }
    case 'toml':
      return { label: 'TOML', tone: 'toml' }
    case 'rs':
      return { label: 'RS', tone: 'rust' }
    case 'py':
      return { label: 'PY', tone: 'py' }
    default:
      return { label: 'FILE', tone: 'file' }
  }
}

function TreeItem({
  node,
  depth,
  activeFilePath,
  expandedPaths,
  onToggleFolder,
  onOpenFile,
}: TreeItemProps) {
  const isExpanded = node.isDir && expandedPaths.has(node.path)
  const isActive = !node.isDir && activeFilePath !== null && samePath(node.path, activeFilePath)
  const badge = node.isDir ? null : fileBadge(node.name)
  const paddingLeft = depth * 14 + 8

  return (
    <>
      <div
        className={`tree-row ${node.isDir ? 'tree-row-folder' : 'tree-row-file'} ${isActive ? 'tree-row-active' : ''}`}
        style={{ paddingLeft }}
        onClick={() => {
          if (node.isDir) {
            onToggleFolder(node.path)
          } else {
            onOpenFile(node.path)
          }
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            if (node.isDir) {
              onToggleFolder(node.path)
            } else {
              onOpenFile(node.path)
            }
          }
        }}
      >
        {node.isDir ? (
          <span className={`tree-caret ${isExpanded ? 'tree-caret-open' : ''}`} />
        ) : (
          <span className="tree-caret-placeholder" />
        )}
        {node.isDir ? (
          <span className="tree-folder-icon" />
        ) : (
          <span className={`tree-file-badge tree-file-badge-${badge?.tone ?? 'file'}`}>{badge?.label ?? 'FILE'}</span>
        )}
        <span className="tree-name">{node.name}</span>
      </div>
      {node.isDir && isExpanded && node.children
        ? node.children.map((child) => (
            <TreeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              activeFilePath={activeFilePath}
              expandedPaths={expandedPaths}
              onToggleFolder={onToggleFolder}
              onOpenFile={onOpenFile}
            />
          ))
        : null}
    </>
  )
}

export function FileTree({ nodes, activeFilePath, expandedPaths, onToggleFolder, onOpenFile }: FileTreeProps) {
  if (!nodes.length) {
    return <div className="panel-empty">该目录为空</div>
  }

  return (
    <div className="tree-root">
      {nodes.map((node) => (
        <TreeItem
          key={node.path}
          node={node}
          depth={0}
          activeFilePath={activeFilePath}
          expandedPaths={expandedPaths}
          onToggleFolder={onToggleFolder}
          onOpenFile={onOpenFile}
        />
      ))}
    </div>
  )
}
