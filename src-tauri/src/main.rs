#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use notify::{event::ModifyKind, Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::cmp::Ordering as CmpOrdering;
use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DirectoryEntry {
  name: String,
  path: String,
  is_dir: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct WorkspaceEventPayload {
  path: String,
  kind: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TerminalOutputPayload {
  session_id: u32,
  data: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TerminalExitPayload {
  session_id: u32,
  exit_code: i32,
}

struct TerminalSession {
  writer: Mutex<Box<dyn Write + Send>>,
  master: Mutex<Box<dyn MasterPty + Send>>,
  child: Mutex<Box<dyn Child + Send>>,
}

#[derive(Default)]
struct TerminalManager {
  next_id: AtomicU32,
  sessions: Arc<Mutex<HashMap<u32, Arc<TerminalSession>>>>,
}

struct WorkspaceWatcher {
  _watcher: RecommendedWatcher,
  stop_tx: mpsc::Sender<()>,
}

impl Drop for WorkspaceWatcher {
  fn drop(&mut self) {
    let _ = self.stop_tx.send(());
  }
}

#[derive(Default)]
struct AppState {
  workspace_root: Mutex<Option<PathBuf>>,
  watcher: Mutex<Option<WorkspaceWatcher>>,
  terminals: TerminalManager,
}

fn strip_verbatim_prefix(path: &Path) -> PathBuf {
  let raw = path.to_string_lossy().to_string();

  if let Some(unc) = raw.strip_prefix(r"\\?\UNC\") {
    return PathBuf::from(format!(r"\\{unc}"));
  }

  if let Some(trimmed) = raw.strip_prefix(r"\\?\") {
    return PathBuf::from(trimmed);
  }

  path.to_path_buf()
}

fn normalize_path(path: &Path) -> String {
  strip_verbatim_prefix(path).to_string_lossy().replace('\\', "/")
}

fn workspace_root(state: &State<AppState>) -> Result<PathBuf, String> {
  let root = state
    .workspace_root
    .lock()
    .map_err(|_| String::from("工作区状态锁已损坏"))?
    .clone();

  root.ok_or_else(|| String::from("请先打开工作区"))
}

fn canonicalize_directory(path: &Path, prefix: &str) -> Result<PathBuf, String> {
  let canonical = fs::canonicalize(path).map_err(|error| format!("{prefix}: {error}"))?;
  if !canonical.is_dir() {
    return Err(String::from("目标路径不是目录"));
  }
  Ok(canonical)
}

fn validate_existing_path(root: &Path, target: &Path) -> Result<PathBuf, String> {
  let canonical_root = fs::canonicalize(root).map_err(|error| format!("工作区不可访问: {error}"))?;
  let canonical_target = fs::canonicalize(target).map_err(|error| format!("路径不可访问: {error}"))?;
  if !canonical_target.starts_with(&canonical_root) {
    return Err(String::from("禁止访问工作区外路径"));
  }
  Ok(canonical_target)
}

fn validate_writable_path(root: &Path, target: &Path) -> Result<PathBuf, String> {
  let canonical_root = fs::canonicalize(root).map_err(|error| format!("工作区不可访问: {error}"))?;

  if target.exists() {
    return validate_existing_path(root, target);
  }

  let parent = target
    .parent()
    .ok_or_else(|| String::from("无法定位目标路径的父目录"))?;
  let canonical_parent =
    fs::canonicalize(parent).map_err(|error| format!("父目录不可访问，无法保存文件: {error}"))?;

  if !canonical_parent.starts_with(&canonical_root) {
    return Err(String::from("禁止写入工作区外路径"));
  }

  let file_name = target
    .file_name()
    .ok_or_else(|| String::from("目标文件名无效"))?
    .to_os_string();

  Ok(canonical_parent.join(file_name))
}

fn event_kind_label(kind: &EventKind) -> &'static str {
  match kind {
    EventKind::Create(_) => "create",
    EventKind::Modify(ModifyKind::Name(_)) => "rename",
    EventKind::Modify(_) => "modify",
    EventKind::Remove(_) => "remove",
    _ => "other",
  }
}

fn flush_workspace_events(app: &AppHandle, pending: &mut HashMap<String, String>) {
  for (path, kind) in pending.drain() {
    let _ = app.emit(
      "workspace-event",
      WorkspaceEventPayload {
        path: path.clone(),
        kind: kind.clone(),
      },
    );
  }
}

fn workspace_watch_worker(
  app: AppHandle,
  root: PathBuf,
  notify_rx: mpsc::Receiver<notify::Result<Event>>,
  stop_rx: mpsc::Receiver<()>,
) {
  let mut pending: HashMap<String, String> = HashMap::new();
  let mut last_activity: Option<Instant> = None;
  let debounce_window = Duration::from_millis(220);

  loop {
    if stop_rx.try_recv().is_ok() {
      flush_workspace_events(&app, &mut pending);
      break;
    }

    match notify_rx.recv_timeout(Duration::from_millis(60)) {
      Ok(Ok(event)) => {
        let kind = String::from(event_kind_label(&event.kind));
        for path in event.paths {
          if path.starts_with(&root) {
            pending.insert(normalize_path(&path), kind.clone());
          }
        }
        last_activity = Some(Instant::now());
      }
      Ok(Err(_)) => {}
      Err(mpsc::RecvTimeoutError::Timeout) => {}
      Err(mpsc::RecvTimeoutError::Disconnected) => break,
    }

    if pending.is_empty() {
      continue;
    }

    if let Some(last) = last_activity {
      if last.elapsed() < debounce_window {
        continue;
      }
    }

    flush_workspace_events(&app, &mut pending);
    last_activity = None;
  }
}

fn start_workspace_watcher(app: &AppHandle, state: &State<AppState>, root: &Path) -> Result<(), String> {
  let mut slot = state
    .watcher
    .lock()
    .map_err(|_| String::from("文件监听器锁已损坏"))?;

  slot.take();

  let watched_root = root.to_path_buf();
  let (notify_tx, notify_rx) = mpsc::channel::<notify::Result<Event>>();
  let notify_tx_clone = notify_tx.clone();

  let mut watcher = RecommendedWatcher::new(
    move |result| {
      let _ = notify_tx_clone.send(result);
    },
    Config::default(),
  )
  .map_err(|error| format!("无法创建文件监听器: {error}"))?;

  watcher
    .watch(&watched_root, RecursiveMode::Recursive)
    .map_err(|error| format!("无法监听工作区目录: {error}"))?;

  let (stop_tx, stop_rx) = mpsc::channel::<()>();
  let app_clone = app.clone();
  let root_clone = watched_root.clone();

  std::thread::spawn(move || workspace_watch_worker(app_clone, root_clone, notify_rx, stop_rx));

  *slot = Some(WorkspaceWatcher {
    _watcher: watcher,
    stop_tx,
  });

  Ok(())
}

fn get_terminal_session(state: &State<AppState>, session_id: u32) -> Result<Arc<TerminalSession>, String> {
  let sessions = state
    .terminals
    .sessions
    .lock()
    .map_err(|_| String::from("终端会话锁已损坏"))?;

  sessions
    .get(&session_id)
    .cloned()
    .ok_or_else(|| String::from("终端会话不存在"))
}

#[tauri::command]
fn pick_workspace() -> Option<String> {
  rfd::FileDialog::new()
    .pick_folder()
    .map(|path| normalize_path(&path))
}

#[tauri::command]
fn set_workspace(path: String, app: AppHandle, state: State<AppState>) -> Result<String, String> {
  let raw_workspace = PathBuf::from(path);
  let canonical_workspace = canonicalize_directory(&raw_workspace, "工作区路径不可用")?;

  {
    let mut root_slot = state
      .workspace_root
      .lock()
      .map_err(|_| String::from("工作区状态锁已损坏"))?;
    *root_slot = Some(canonical_workspace.clone());
  }

  start_workspace_watcher(&app, &state, &canonical_workspace)?;

  Ok(normalize_path(&canonical_workspace))
}

#[tauri::command]
fn list_directory(path: String, state: State<AppState>) -> Result<Vec<DirectoryEntry>, String> {
  let root = workspace_root(&state)?;
  let target = validate_existing_path(&root, Path::new(&path))?;

  if !target.is_dir() {
    return Err(String::from("目标路径不是目录"));
  }

  let mut entries = Vec::new();
  let reader = fs::read_dir(target).map_err(|error| format!("读取目录失败: {error}"))?;

  for item in reader {
    let entry = match item {
      Ok(value) => value,
      Err(_) => continue,
    };

    let metadata = match entry.metadata() {
      Ok(value) => value,
      Err(_) => continue,
    };

    entries.push(DirectoryEntry {
      name: entry.file_name().to_string_lossy().to_string(),
      path: normalize_path(&entry.path()),
      is_dir: metadata.is_dir(),
    });
  }

  entries.sort_by(|left, right| match (left.is_dir, right.is_dir) {
    (true, false) => CmpOrdering::Less,
    (false, true) => CmpOrdering::Greater,
    _ => left.name.to_lowercase().cmp(&right.name.to_lowercase()),
  });

  Ok(entries)
}

#[tauri::command]
fn read_file(path: String, state: State<AppState>) -> Result<String, String> {
  let root = workspace_root(&state)?;
  let target = validate_existing_path(&root, Path::new(&path))?;

  if !target.is_file() {
    return Err(String::from("目标路径不是文件"));
  }

  let bytes = fs::read(target).map_err(|error| format!("读取文件失败: {error}"))?;
  Ok(String::from_utf8_lossy(&bytes).to_string())
}

#[tauri::command]
fn write_file(path: String, content: String, state: State<AppState>) -> Result<(), String> {
  let root = workspace_root(&state)?;
  let target = validate_writable_path(&root, Path::new(&path))?;

  if let Some(parent) = target.parent() {
    fs::create_dir_all(parent).map_err(|error| format!("创建父目录失败: {error}"))?;
  }

  fs::write(target, content).map_err(|error| format!("写入文件失败: {error}"))?;
  Ok(())
}

#[tauri::command]
fn start_terminal(workspace_path: String, app: AppHandle, state: State<AppState>) -> Result<u32, String> {
  let workspace = canonicalize_directory(Path::new(&workspace_path), "终端工作目录不可用")?;
  let workspace_for_shell = strip_verbatim_prefix(&workspace);

  let pty_system = native_pty_system();
  let pty_pair = pty_system
    .openpty(PtySize {
      rows: 32,
      cols: 120,
      pixel_width: 0,
      pixel_height: 0,
    })
    .map_err(|error| format!("无法创建 PTY: {error}"))?;

  let shell = std::env::var("COMSPEC").unwrap_or_else(|_| String::from("cmd.exe"));
  let mut command = CommandBuilder::new(shell);
  command.cwd(workspace_for_shell);
  command.arg("/Q");

  let child = pty_pair
    .slave
    .spawn_command(command)
    .map_err(|error| format!("无法启动 CMD: {error}"))?;
  drop(pty_pair.slave);

  let writer = pty_pair
    .master
    .take_writer()
    .map_err(|error| format!("无法获取终端写入流: {error}"))?;
  let mut reader = pty_pair
    .master
    .try_clone_reader()
    .map_err(|error| format!("无法获取终端读取流: {error}"))?;

  let session_id = state
    .terminals
    .next_id
    .fetch_add(1, Ordering::Relaxed)
    .saturating_add(1);

  let session = Arc::new(TerminalSession {
    writer: Mutex::new(writer),
    master: Mutex::new(pty_pair.master),
    child: Mutex::new(child),
  });

  {
    let mut sessions = state
      .terminals
      .sessions
      .lock()
      .map_err(|_| String::from("终端会话锁已损坏"))?;
    sessions.insert(session_id, Arc::clone(&session));
  }

  let app_for_thread = app.clone();
  std::thread::spawn(move || {
    let mut buffer = [0u8; 4096];

    loop {
      match reader.read(&mut buffer) {
        Ok(0) => break,
        Ok(size) => {
          let data = String::from_utf8_lossy(&buffer[..size]).to_string();
          let event_name = format!("terminal-output-{session_id}");
          let _ = app_for_thread.emit(
            event_name.as_str(),
            TerminalOutputPayload { session_id, data },
          );
        }
        Err(_) => break,
      }
    }

    let exit_event_name = format!("terminal-exit-{session_id}");
    let _ = app_for_thread.emit(
      exit_event_name.as_str(),
      TerminalExitPayload {
        session_id,
        exit_code: 0,
      },
    );

    let app_state = app_for_thread.state::<AppState>();
    if let Ok(mut sessions) = app_state.terminals.sessions.lock() {
      sessions.remove(&session_id);
    };
  });

  Ok(session_id)
}

#[tauri::command]
fn terminal_write(session_id: u32, data: String, state: State<AppState>) -> Result<(), String> {
  if data.is_empty() {
    return Ok(());
  }

  let session = get_terminal_session(&state, session_id)?;
  let mut writer = session
    .writer
    .lock()
    .map_err(|_| String::from("终端写入流锁已损坏"))?;
  writer
    .write_all(data.as_bytes())
    .map_err(|error| format!("写入终端失败: {error}"))?;
  writer.flush().map_err(|error| format!("刷新终端失败: {error}"))?;
  Ok(())
}

#[tauri::command]
fn terminal_resize(session_id: u32, cols: u16, rows: u16, state: State<AppState>) -> Result<(), String> {
  let session = get_terminal_session(&state, session_id)?;
  let master = session
    .master
    .lock()
    .map_err(|_| String::from("终端尺寸锁已损坏"))?;
  master
    .resize(PtySize {
      cols: cols.max(1),
      rows: rows.max(1),
      pixel_width: 0,
      pixel_height: 0,
    })
    .map_err(|error| format!("调整终端尺寸失败: {error}"))?;
  Ok(())
}

#[tauri::command]
fn terminal_close(session_id: u32, state: State<AppState>) -> Result<(), String> {
  let session = {
    let mut sessions = state
      .terminals
      .sessions
      .lock()
      .map_err(|_| String::from("终端会话锁已损坏"))?;
    sessions.remove(&session_id)
  }
  .ok_or_else(|| String::from("终端会话不存在"))?;

  if let Ok(mut child) = session.child.lock() {
    let _ = child.kill();
  }

  Ok(())
}

fn main() {
  tauri::Builder::default()
    .manage(AppState::default())
    .invoke_handler(tauri::generate_handler![
      pick_workspace,
      set_workspace,
      list_directory,
      read_file,
      write_file,
      start_terminal,
      terminal_write,
      terminal_resize,
      terminal_close
    ])
    .run(tauri::generate_context!())
    .expect("failed to run LiteCode Desk")
}
