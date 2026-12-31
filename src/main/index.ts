import { app, shell, BrowserWindow, dialog, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import {
  applyStagingAction,
  checkoutBranch as checkoutBranchInRepository,
  commitStagedChanges,
  loadCommitFiles,
  loadFilePreview,
  loadRepository,
  loadRepositoryRevision,
  pullBranch as pullBranchInRepository,
  pushBranch as pushBranchInRepository,
  RepositoryError
} from './git'
import {
  CHECKOUT_BRANCH_CHANNEL,
  COMMIT_CHANGES_CHANNEL,
  COMMIT_FILES_CHANNEL,
  FILE_PREVIEW_CHANNEL,
  OPEN_REPOSITORY_CHANNEL,
  PULL_CHANNEL,
  PUSH_CHANNEL,
  REFRESH_REPOSITORY_CHANNEL,
  REPOSITORY_REVISION_CHANNEL,
  STAGING_CHANNEL,
  type CheckoutBranchResult,
  type CommitChangesResult,
  type CommitMessageInput,
  type CommitFilesResult,
  type FilePreviewResult,
  type FilePreviewTarget,
  type GitFileChange,
  type GitFileStatus,
  type OpenRepositoryResult,
  type PullResult,
  type PushResult,
  type RefreshRepositoryResult,
  type RepositoryRevisionResult,
  type ResetBranchPrompt,
  type StagingAction,
  type StagingResult
} from '../shared/git'

const FILE_STATUSES: readonly GitFileStatus[] = [
  'added',
  'modified',
  'deleted',
  'renamed',
  'copied',
  'typechange',
  'untracked',
  'conflicted'
]

function isFilePreviewTarget(value: unknown): value is FilePreviewTarget {
  if (typeof value !== 'object' || value === null) return false
  const target = value as Record<string, unknown>
  if (typeof target.path !== 'string' || target.path.length === 0) return false
  if (target.oldPath !== null && typeof target.oldPath !== 'string') return false
  if (
    typeof target.status !== 'string' ||
    !FILE_STATUSES.includes(target.status as GitFileStatus)
  ) {
    return false
  }
  if (typeof target.source !== 'object' || target.source === null) return false
  const source = target.source as Record<string, unknown>
  if (source.kind === 'commit') {
    return typeof source.hash === 'string' && source.hash.length > 0
  }
  if (source.kind === 'working') {
    return source.side === 'staged' || source.side === 'unstaged'
  }
  return false
}

function isGitFileChange(value: unknown): value is GitFileChange {
  if (typeof value !== 'object' || value === null) return false
  const change = value as Record<string, unknown>
  return (
    typeof change.path === 'string' &&
    change.path.length > 0 &&
    (change.oldPath === null || typeof change.oldPath === 'string') &&
    typeof change.status === 'string' &&
    FILE_STATUSES.includes(change.status as GitFileStatus)
  )
}

function isStagingAction(value: unknown): value is StagingAction {
  if (typeof value !== 'object' || value === null) return false
  const action = value as Record<string, unknown>
  if (action.kind === 'stage' || action.kind === 'unstage') {
    return isGitFileChange(action.change)
  }
  if (
    action.kind === 'stage-hunk' ||
    action.kind === 'unstage-hunk' ||
    action.kind === 'stage-line' ||
    action.kind === 'unstage-line'
  ) {
    const target = action.target
    if (
      !isFilePreviewTarget(target) ||
      target.source.kind !== 'working' ||
      typeof action.hunkId !== 'string' ||
      action.hunkId.length === 0 ||
      typeof action.fingerprint !== 'string' ||
      action.fingerprint.length === 0
    ) {
      return false
    }
    if (action.kind === 'stage-line' || action.kind === 'unstage-line') {
      return typeof action.lineId === 'string' && action.lineId.length > 0
    }
    return true
  }
  return action.kind === 'stage-all' || action.kind === 'unstage-all'
}

function isCommitMessageInput(value: unknown): value is CommitMessageInput {
  if (typeof value !== 'object' || value === null) return false
  const message = value as Record<string, unknown>
  return typeof message.summary === 'string' && typeof message.description === 'string'
}

function repositoryErrorResult(
  error: unknown,
  fallback: string
): { status: 'error'; message: string } {
  if (error instanceof RepositoryError) {
    return { status: 'error', message: error.message }
  }
  console.error(error)
  return { status: 'error', message: fallback }
}

async function openRepository(event: Electron.IpcMainInvokeEvent): Promise<OpenRepositoryResult> {
  const owner = BrowserWindow.fromWebContents(event.sender)
  const options: Electron.OpenDialogOptions = {
    title: 'Open Git repository',
    buttonLabel: 'Open repository',
    properties: ['openDirectory']
  }

  const selection = owner
    ? await dialog.showOpenDialog(owner, options)
    : await dialog.showOpenDialog(options)

  if (selection.canceled || selection.filePaths.length === 0) {
    return { status: 'canceled' }
  }

  try {
    return { status: 'ok', repo: await loadRepository(selection.filePaths[0]) }
  } catch (error) {
    return repositoryErrorResult(error, 'Could not open this repository.')
  }
}

/**
 * Re-read the repository the renderer already has open. Read-only: used by the
 * working-tree refresh button so external changes show up without reopening.
 */
async function refreshRepository(
  _event: Electron.IpcMainInvokeEvent,
  root: unknown
): Promise<RefreshRepositoryResult> {
  if (typeof root !== 'string' || root.length === 0) {
    return { status: 'error', message: 'Could not refresh this repository.' }
  }

  try {
    return { status: 'ok', repo: await loadRepository(root) }
  } catch (error) {
    return repositoryErrorResult(error, 'Could not refresh this repository.')
  }
}

/**
 * Cheap change check for live refresh. The renderer compares this fingerprint
 * with the snapshot it already has; only a mismatch requests the full snapshot.
 */
async function repositoryRevision(
  _event: Electron.IpcMainInvokeEvent,
  root: unknown
): Promise<RepositoryRevisionResult> {
  if (typeof root !== 'string' || root.length === 0) {
    return { status: 'error', message: 'Could not check this repository for changes.' }
  }

  try {
    return { status: 'ok', revision: await loadRepositoryRevision(root) }
  } catch (error) {
    return repositoryErrorResult(error, 'Could not check this repository for changes.')
  }
}

/** Stage or unstage one change, or every change, and return the new snapshot. */
async function stageChanges(
  _event: Electron.IpcMainInvokeEvent,
  root: unknown,
  action: unknown
): Promise<StagingResult> {
  if (typeof root !== 'string' || root.length === 0 || !isStagingAction(action)) {
    return { status: 'error', message: 'Could not update staging for this repository.' }
  }

  try {
    return { status: 'ok', repo: await applyStagingAction(root, action) }
  } catch (error) {
    return repositoryErrorResult(error, 'Could not update staging for this repository.')
  }
}

/** Commit everything in the index with the supplied summary and description. */
async function commitChanges(
  _event: Electron.IpcMainInvokeEvent,
  root: unknown,
  message: unknown
): Promise<CommitChangesResult> {
  if (typeof root !== 'string' || root.length === 0 || !isCommitMessageInput(message)) {
    return { status: 'error', message: 'Could not create this commit.' }
  }

  try {
    return { status: 'ok', repo: await commitStagedChanges(root, message) }
  } catch (error) {
    return repositoryErrorResult(error, 'Could not create this commit.')
  }
}

/** Check out a branch from a chip double-click, then return the new snapshot. */
async function checkoutBranch(
  _event: Electron.IpcMainInvokeEvent,
  root: unknown,
  fullName: unknown,
  confirmed: unknown
): Promise<CheckoutBranchResult> {
  if (
    typeof root !== 'string' ||
    root.length === 0 ||
    typeof fullName !== 'string' ||
    fullName.length === 0
  ) {
    return { status: 'error', message: 'Could not switch branches.' }
  }

  try {
    let prompt: ResetBranchPrompt | null = null
    const repo = await checkoutBranchInRepository(root, fullName, {
      confirmReset: async (details) => {
        if (confirmed === true) return true
        prompt = details
        return false
      }
    })
    if (prompt !== null) return { status: 'confirmation-required', prompt }
    return { status: 'ok', repo }
  } catch (error) {
    return repositoryErrorResult(error, 'Could not switch branches.')
  }
}

/** Push the current branch, returning a prompt instead when the remote is ahead. */
async function pushBranch(
  _event: Electron.IpcMainInvokeEvent,
  root: unknown,
  options: unknown
): Promise<PushResult> {
  let force = false
  if (options !== undefined) {
    if (typeof options !== 'object' || options === null) {
      return { status: 'error', message: 'Could not push this branch.' }
    }
    const value = (options as { force?: unknown }).force
    if (value !== undefined && typeof value !== 'boolean') {
      return { status: 'error', message: 'Could not push this branch.' }
    }
    force = value === true
  }
  if (typeof root !== 'string' || root.length === 0) {
    return { status: 'error', message: 'Could not push this branch.' }
  }

  try {
    return await pushBranchInRepository(root, { force })
  } catch (error) {
    return repositoryErrorResult(error, 'Could not push this branch.')
  }
}

/** Fast-forward the current branch from its upstream branch. */
async function pullBranch(_event: Electron.IpcMainInvokeEvent, root: unknown): Promise<PullResult> {
  if (typeof root !== 'string' || root.length === 0) {
    return { status: 'error', message: 'Could not fast-forward this branch.' }
  }

  try {
    return { status: 'ok', repo: await pullBranchInRepository(root) }
  } catch (error) {
    return repositoryErrorResult(error, 'Could not fast-forward this branch.')
  }
}

/** Read the files changed by one commit for the commit-details panel. */
async function commitFiles(
  _event: Electron.IpcMainInvokeEvent,
  root: unknown,
  hash: unknown
): Promise<CommitFilesResult> {
  if (
    typeof root !== 'string' ||
    root.length === 0 ||
    typeof hash !== 'string' ||
    hash.length === 0
  ) {
    return { status: 'error', message: 'Could not read the files for this commit.' }
  }

  try {
    return { status: 'ok', files: await loadCommitFiles(root, hash) }
  } catch (error) {
    return repositoryErrorResult(error, 'Could not read the files for this commit.')
  }
}

/** Read only the text diff for one changed file, with binary/format checks in main. */
async function filePreview(
  _event: Electron.IpcMainInvokeEvent,
  root: unknown,
  target: unknown
): Promise<FilePreviewResult> {
  if (typeof root !== 'string' || root.length === 0 || !isFilePreviewTarget(target)) {
    return { status: 'error', message: 'Could not preview this file.' }
  }

  try {
    return await loadFilePreview(root, target)
  } catch (error) {
    return repositoryErrorResult(error, 'Could not preview this file.')
  }
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 720,
    minHeight: 480,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#14151a',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.handle(OPEN_REPOSITORY_CHANNEL, openRepository)
  ipcMain.handle(REFRESH_REPOSITORY_CHANNEL, refreshRepository)
  ipcMain.handle(REPOSITORY_REVISION_CHANNEL, repositoryRevision)
  ipcMain.handle(STAGING_CHANNEL, stageChanges)
  ipcMain.handle(COMMIT_CHANGES_CHANNEL, commitChanges)
  ipcMain.handle(CHECKOUT_BRANCH_CHANNEL, checkoutBranch)
  ipcMain.handle(PUSH_CHANNEL, pushBranch)
  ipcMain.handle(PULL_CHANNEL, pullBranch)
  ipcMain.handle(COMMIT_FILES_CHANNEL, commitFiles)
  ipcMain.handle(FILE_PREVIEW_CHANNEL, filePreview)

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
