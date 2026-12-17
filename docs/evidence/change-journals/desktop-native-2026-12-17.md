# The desktop process is authored natively

**Status:** built; the engine is pinned at `92212b71`
**Date:** 2026-12-17

## Why

Owner, 2026-12-16: "resume getting rrflow natively supporting all the remaining code in
connectome". Starting, windows, opening files and links, the list of files that may be read, and the
macOS dock menu were the largest part left of the upstream client: most lines of `open.rs`,
`main.rs`, `window.rs`, `paths.rs`, `appbar.rs` and `whitelist.rs`.

## Where they went, in `src-tauri/src/`

| Subject | Now |
|---|---|
| starting, what each event does, stopping | `main.rs` |
| what the system asked to open | `opened.rs` |
| query files, and which of them may be read and written | `query_files.rs` |
| files and folders linked in the Workbench, unchanged | `linked_paths.rs` |
| windows | `window.rs` |
| replacing a kept file whole | `stored.rs`, used by `config.rs` and `query_files.rs` |
| the macOS dock menu | `dock.rs` |
| where things are kept | `paths.rs` |

## Defects fixed

- Opening a query file that was moved or deleted ended the whole application while it ran, and the
  engines it had started with it. The window now says that the file is not there.
- Windows opened within one second were given the same name: all but one failed, and the pages of
  the application crashed.
- A file or link asked for while another waited took its place, and one that came as a window was
  taking others was lost.
- A relative path on a command line was ignored.
- Starting Connectome again brought any window to the front, and not one that was minimized. It is
  now the one used last.
- The application served all of its pages to every program on the computer at port 24454. Nothing
  used that, and it is gone.
- The log was filled with other libraries' debugging, so what matters was soon pushed out.

## Evidence

- The preview desktop application, before: a missing file ended it (exit code 0xC0000409), and four
  windows at once gave "WindowLabelAlreadyExists". After: the file is named as missing, four windows
  open, and two files opened one after the other, one by a relative path, are two tabs.
- 115 native tests, 10 of them new: command lines, requests taken once, refusals with their reason,
  files allowed at once from 16 threads, a kept file replaced whole.

## Not done

- macOS and Linux: compiled and tested by CI only. The dock menu was not opened.
- A link was not opened from a browser; that it is read is tested.
- The Workbench may still write a text file at any path it names, as before.
