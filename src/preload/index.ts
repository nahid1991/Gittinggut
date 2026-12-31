import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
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
  type OpenRepositoryResult,
  type PullResult,
  type PushResult,
  type RefreshRepositoryResult,
  type RepositoryRevisionResult,
  type StagingAction,
  type StagingResult,
  type RendererApi
} from '../shared/git'

// Custom APIs for renderer
const api: RendererApi = {
  openRepository: (): Promise<OpenRepositoryResult> => ipcRenderer.invoke(OPEN_REPOSITORY_CHANNEL),
  refreshRepository: (root: string): Promise<RefreshRepositoryResult> =>
    ipcRenderer.invoke(REFRESH_REPOSITORY_CHANNEL, root),
  repositoryRevision: (root: string): Promise<RepositoryRevisionResult> =>
    ipcRenderer.invoke(REPOSITORY_REVISION_CHANNEL, root),
  stageChanges: (root: string, action: StagingAction): Promise<StagingResult> =>
    ipcRenderer.invoke(STAGING_CHANNEL, root, action),
  commitChanges: (root: string, message: CommitMessageInput): Promise<CommitChangesResult> =>
    ipcRenderer.invoke(COMMIT_CHANGES_CHANNEL, root, message),
  push: (root: string, options?: { force?: boolean }): Promise<PushResult> =>
    ipcRenderer.invoke(PUSH_CHANNEL, root, options),
  pull: (root: string): Promise<PullResult> => ipcRenderer.invoke(PULL_CHANNEL, root),
  checkoutBranch: (
    root: string,
    fullName: string,
    confirmed = false
  ): Promise<CheckoutBranchResult> =>
    ipcRenderer.invoke(CHECKOUT_BRANCH_CHANNEL, root, fullName, confirmed),
  commitFiles: (root: string, hash: string): Promise<CommitFilesResult> =>
    ipcRenderer.invoke(COMMIT_FILES_CHANNEL, root, hash),
  filePreview: (root: string, target: FilePreviewTarget): Promise<FilePreviewResult> =>
    ipcRenderer.invoke(FILE_PREVIEW_CHANNEL, root, target)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
