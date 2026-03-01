# LiteCode Desk

English | [中文](./README.md)

LiteCode Desk is a lightweight desktop workspace for Windows.  
It combines **file tree (left) + code editor (center) + terminal (right)** in one window, so you can complete the full loop: run CLI commands, inspect generated files, and edit immediately.

![LiteCode Desk Screenshot](./show.png)

## Why LiteCode Desk

Typical development workflows are fragmented across terminal, file explorer, and IDE.  
LiteCode Desk focuses on reducing context switching with a single-loop experience:

- Run any CLI in the terminal (for example, `codex`)
- See file updates in the left tree immediately
- Open, edit, and save in the center editor

## Features

- Three-pane layout: File Tree + Monaco Editor + CMD Terminal
- Workspace picker with visible current path
- Lazy-loaded directory tree (expand on demand)
- Monaco syntax highlighting (`ts/tsx/js/jsx/json/md`, and more)
- `Ctrl+S` save with clear dirty/saved state
- Real PTY terminal (interactive input/output, not a fake console)
- Workspace file watching (external terminal edits reflected in UI)
- Conflict protection for externally modified files
- Settings page mode switch: `Lightweight mode` (syntax highlighting only) / `Strict mode` (Monaco diagnostics enabled)

## Tech Stack

- Desktop: Tauri 2
- Frontend: React + Vite + TypeScript
- Editor: Monaco Editor
- Terminal: xterm.js + Rust PTY (`portable-pty`)
- File Watch: Rust `notify`

## Project Structure

```text
.
├─ src/                 # React frontend
├─ src-tauri/           # Tauri + Rust backend
├─ show.png             # Screenshot used in README
├─ requirement.md       # Product requirement notes
├─ README.md            # Chinese README
└─ README.en.md         # English README
```

## Prerequisites (Windows)

- Node.js 20+
- Rust toolchain (`rustup`, MSVC target)
- Microsoft C++ Build Tools (with Windows SDK)
- WebView2 Runtime

## Quick Start

```powershell
# 1) Install dependencies
npm.cmd install

# 2) Run desktop app in dev mode
npm.cmd run tauri:dev
```

If you only want the frontend dev server:

```powershell
npm.cmd run dev
```

## Build

```powershell
npm.cmd run tauri:build
```

## Product Positioning

- LiteCode Desk does **not** embed any LLM/chat panel
- AI/agent capability is obtained by running external CLI tools in the right terminal
- It is a lightweight workspace, not a full IDE

## Roadmap

- Multi-tabs and quick file search (Ctrl+P style)
- File context actions (new/rename/delete)
- Better terminal experience (multi-session and interaction polish)
- Better conflict handling (for example, diff view)

## Contributing

Issues and pull requests are welcome.

- Bug reports: include repro steps, expected behavior, and actual behavior
- Feature requests: describe the scenario and expected benefit
- PRs: keep changes focused and include clear notes

## License

MIT. See [LICENSE](./LICENSE).
