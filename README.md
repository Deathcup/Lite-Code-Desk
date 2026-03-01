# LiteCode Desk

[English](./README.en.md) | 中文

LiteCode Desk 是一个面向 Windows 的轻量桌面开发工具。  
它把 **文件树（左）+ 代码编辑器（中）+ 命令行终端（右）** 合并到一个窗口里，让你在同一视图中完成「运行 CLI -> 查看产物 -> 立即编辑」。

![LiteCode Desk Screenshot](./show.png)

## Why LiteCode Desk

常见开发流程通常需要在终端、文件管理器、IDE 之间频繁切换。  
LiteCode Desk 的目标是减少切换成本，专注于以下闭环：

- 在终端运行任意 CLI（如 `codex`）
- 左侧文件树立即看到变化
- 中间编辑器立刻查看/修改并保存

## Features

- 三栏工作台：文件树 + Monaco 编辑器 + CMD 终端
- 工作区选择与路径显示
- 文件树懒加载（按需展开目录）
- Monaco 语法高亮（`ts/tsx/js/jsx/json/md` 等）
- `Ctrl+S` 保存与未保存状态显示
- 终端使用真实 PTY（非假终端），支持交互输入输出
- 外部文件变更监听（终端改代码后自动刷新）
- 冲突保护：当前文件有未保存内容时，不会被静默覆盖
- 设置页模式切换：`轻量模式`（只高亮，不展示诊断报错）/ `严格模式`（启用 Monaco 内置支持语言诊断）

## Tech Stack

- Desktop: Tauri 2
- Frontend: React + Vite + TypeScript
- Editor: Monaco Editor
- Terminal: xterm.js + Rust PTY (`portable-pty`)
- File Watch: Rust `notify`

## Project Structure

```text
.
├─ src/                 # React 前端
├─ src-tauri/           # Tauri + Rust 后端
├─ show.png             # README 截图
├─ requirement.md       # 需求说明
├─ README.md            # 中文说明
└─ README.en.md         # English README
```

## Prerequisites (Windows)

- Node.js 20+
- Rust toolchain (`rustup`, MSVC 目标)
- Microsoft C++ Build Tools（含 Windows SDK）
- WebView2 Runtime

## Quick Start

```powershell
# 1) 安装依赖
npm.cmd install

# 2) 启动桌面应用（开发模式）
npm.cmd run tauri:dev
```

如果只想启动前端：

```powershell
npm.cmd run dev
```

## Build

```powershell
npm.cmd run tauri:build
```

## Product Positioning

- LiteCode Desk **不内置**任何大模型或聊天面板
- AI/Agent 能力通过右侧终端运行外部 CLI 获得
- 它是一个轻量开发工作台，而不是完整 IDE

## Roadmap

- 多标签与快速文件搜索（类似 Ctrl+P）
- 文件右键操作（新建/重命名/删除）
- 更完善的终端体验（多会话、更多交互细节）
- 冲突处理增强（如 diff 视图）

## Contributing

欢迎提交 Issue 和 PR。

- Bug report: 描述复现步骤、期望结果、实际结果
- Feature request: 说明场景和收益
- PR: 请保持改动聚焦，并附上必要说明

## License

MIT. See [LICENSE](./LICENSE).
