<div align="center">

# Gittinggut

**A desktop Git client for understanding repository history — and building commits from the diff.**

[![Electron](https://img.shields.io/badge/Electron-44-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/tests-75%20passing-2f855a)](#development-checks)

[Overview](#overview) · [Features](#features) · [Getting started](#getting-started) · [Project structure](#project-structure) · [Technical guides](#technical-guides)

</div>

## Overview

Gittinggut is an Electron desktop app for exploring Git repositories visually and making small, deliberate commits. It draws the commit history as a lane graph, expands commits into their message and changed files, and opens any changed file as a readable unified diff.

The working-tree pane is built around a three-step workflow: **read the diff → stage exactly what belongs in the commit → write the commit message**. Staging works at file, hunk, or individual-line granularity, and every write goes through the same typed main-process boundary as the rest of the app.

The project is currently at the end of **Phase 3**.

## Features

### Repository and history

- Open a repository from a native folder picker; one repository is open at a time.
- Read all reachable commits and refs with `git`, then render them through a virtualized graph.
- Lane-based commit graph with branch and tag chips, merge nodes, commit rows, and author avatars.
- Check out a local or remote branch by double-clicking its chip. A remote branch creates a matching tracking branch when needed. An existing same-name local branch that is ahead, behind, or diverged shows a “Reset local here?” prompt. When the local branch is ahead or diverged, confirming soft-resets it to the remote branch so its changes stay staged; when it is only behind, confirming hard-resets it and discards staged or unstaged changes to tracked files.
- **Push** the current branch from the top toolbar. A branch with no upstream pushes to the only configured remote and sets that upstream; with several remotes it stays disabled until an upstream is configured.
- When the remote branch has commits the local branch lacks, a dialog offers a **fast-forward** (only when it is possible; it never creates a merge commit) or a **force push** using `--force-with-lease`, which discards the remote commits.
- Refresh automatically while a repository is open. Unchanged polls use a cheap SHA-256 revision of HEAD, refs, and the working tree; the full commit history is reloaded only when that revision changes.

### Commit details and file diffs

- Expand a commit to view its subject, message body, author, committer, co-authors, and date information.
- List the files changed by a commit relative to its first parent.
- Open a read-only unified diff for changed files from a commit, the staged index, or the unstaged working tree.
- Keep the originating file row highlighted while its diff preview is open, in both the working-tree and commit file lists.
- Show old/new line numbers, additions/removals, and explicit unavailable states for binary, format-only, oversized, and conflicted files.
- Detect content limits and binary data before rendering; previews are capped at 512 kB per side and 4,000 rendered lines.

### Staging and committing

- **Whole file:** Stage File / Unstage File on hover; Stage All Changes / Unstage All Changes in section headers.
- **Hunk:** Stage Hunk / Unstage Hunk from each diff header.
- **Line:** Hover an added or removed line to reveal its `+` gutter icon (stage) or `−` gutter icon (unstage); clicking the icon stages or unstages that line.
- Works from both the Path and Tree views of the working tree.
- Whole-file and bulk actions use literal, validated repository paths; hunk and line actions build a filtered patch and apply it with `git apply --cached --recount`.
- Stale diff selections are rejected with a fingerprint check before a patch is applied.
- The commit composer takes a summary (72-character counter) plus an optional description and provides an enabled state only when there is staged content and a summary.
- Commits support a subject and multiline body; unstaged changes are left untouched and the graph refreshes after the commit.

### Interface

- Working-tree layout: 33% unstaged, 33% staged, and 34% commit composer, with independently scrolling file lists.
- Stale-while-refreshing snapshot handling: late poll replies cannot overwrite a newer checkout, stage, or commit.
- Explicit loading, empty, error, and unavailable states throughout the panes.
- Branch-reset and push prompts appear as a title-only strip overlaid on the top bar, covering the repo controls beneath instead of taking a row in the layout, so the content below never shifts.
- The current-branch chip in the top bar truncates long names with an ellipsis and expands to the full name, overlapping its neighbours, on hover or keyboard focus.
- Push outcomes appear as dismissible toasts in the bottom-right corner: success and up-to-date notices auto-dismiss, and failures stay a little longer.
- No AI composer, destructive discard flow, amend UI, or editing in this phase.

## Getting started

### Requirements

- **Node.js 22.12+** (required by Electron 44)
- **npm**
- **Git 2.23+** available on your `PATH`
- A Git working tree to open in the app

### Install and run

```bash
git clone https://github.com/nahid1991/Gittinggut.git
cd Gittinggut
npm install
npm run dev
```

`npm run dev` starts Electron Vite in watch mode: main/preload changes rebuild and restart the Electron process, and renderer changes update through HMR.

### Open a repository

1. Select **Open repository** and choose any folder inside a Git working tree.
2. Click the **// WIP** row above the history to open the working-tree pane.
3. Click a changed file to open its diff.
4. Stage or unstage from the row, the hunk header, or a changed line’s gutter or clickable body.
5. Enter a commit summary, optionally add a description, and submit **Commit Staged Changes**.

## Scripts

| Command               | Purpose                                                     |
| --------------------- | ----------------------------------------------------------- |
| `npm run dev`         | Start Electron Vite in watch mode                           |
| `npm run build`       | Typecheck and build the main, preload, and renderer bundles |
| `npm start`           | Preview the production build                                |
| `npm run build:win`   | Build a Windows package with electron-builder               |
| `npm run build:mac`   | Build a macOS package with electron-builder                 |
| `npm run build:linux` | Build a Linux package with electron-builder                 |
| `npm test`            | Run the Node test suite (75 tests)                          |
| `npm run typecheck`   | Typecheck the node and web TypeScript projects              |
| `npm run lint`        | Run ESLint with the project’s Prettier rules                |
| `npm run format`      | Format the repository with Prettier                         |

### Development checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

The tests use temporary real Git repositories for the Git-touching behaviour; parsers and diff builders are tested as pure functions. No Git operations are mocked.

## Project structure

```text
src/
  main/        Electron main process — git.ts, diff.ts, IPC handlers
  preload/     contextBridge API exposed as window.api
  shared/      Shared TypeScript contracts and channel names
  renderer/    React UI
    src/
      components/  Commit graph, details, working tree, diff preview, commit composer
      lib/         Graph layout, file tree, avatar and formatting helpers
      assets/      Styling
tests/         Node test suites for Git, diff, preview, stage and commit behaviour
docs/          Technical guides for each phase
resources/     Application icons
```

### Architecture notes

- The **renderer never runs Git**. React calls `window.api.*`; preload forwards the call through `ipcRenderer.invoke`; `ipcMain.handle` validates it and calls the relevant function in `src/main/git.ts`.
- Read and write operations return typed result unions. Mutating operations return a fresh `RepoSnapshot`, which becomes the new renderer state.
- Live refresh first calls `repo:revision`. The full snapshot is loaded only if that short revision differs from the displayed one; hidden windows and in-flight staging/commit operations pause the poll.
- A `FileDiffPreview` contains structured hunks, stable hunk/line IDs, and a SHA-256 fingerprint. Main regenerates the diff, checks the fingerprint, and builds the patch from IDs; the renderer never submits arbitrary patch text.
- Staging patches are applied to the index only (`git apply --cached`). Temporary patch and message files are removed in `finally` blocks.
- Commit messages are written to a temporary file and passed with `git commit --file … --cleanup=whitespace`, preserving headings and avoiding shell quoting issues.

## Technology

- **Electron 44** with **electron-vite**
- **React 19** + **TypeScript 5.9**
- **simple-git** for Git process orchestration
- **@tanstack/react-virtual** for the commit graph viewport
- **lucide-react** icons
- Node’s built-in `node:test` runner for tests

No additional runtime dependency was introduced for the Phase 3 staging or commit features.

## Technical guides

These guides walk through the architecture and each phase’s commits in detail:

- [Phase 1 — Opening a repository and drawing its commit graph](docs/phase-1-technical-guide.pdf)
- [Phase 2 — Inspect, refresh, polish](docs/phase-2-technical-guide.pdf)
- [Phase 3 — Details, staging and commit](docs/phase-3-technical-guide.pdf)

## Current scope and limitations

- One repository is open at a time; layout and selection are not persisted across restarts.
- Hunk and line staging currently applies only to **modified tracked text files**. Untracked, added, deleted, renamed/copied, conflicted, binary, and format-only files remain file-level-only or read-only.
- Individual-line staging is unavailable for files without a trailing newline; whole-hunk staging still works.
- Staging excludes **discard hunk/line**, commit **amend**, and conflict-resolution controls.
- **Push** is implemented, and a prompt's fast-forward uses `git pull --ff-only`. A diverged branch can only be force-pushed from the prompt; merge commits, rebase, tag pushing, a separate fetch control, and conflict resolution are not implemented.
- Confirming a reset of a local branch that is only behind is a hard reset: staged or unstaged changes to tracked files are discarded (untracked files are left alone unless they would be overwritten). Ahead or diverged branches are soft-reset instead, which keeps those changes in the index and working tree.
- The live check is polling, not a filesystem watcher. The initial repository load still reads the complete reachable history.
- Graphify output under `graphify-out/` is generated tooling documentation and is not imported by the application.
