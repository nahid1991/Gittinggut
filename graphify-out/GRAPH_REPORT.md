# Graph Report - Gitkraken clone  (2026-12-31)

## Corpus Check
- 65 files · ~36,954 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 3)

## Summary
- 526 nodes · 1263 edges · 20 communities (18 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 10 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2d5f9067`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- package.json
- devDependencies
- shared/git.ts
- electron-builder.yml
- WorkingTree.tsx
- shared/git.ts
- RepoPane.tsx
- GitRef
- scripts
- compilerOptions
- tsconfig.node.json
- tsconfig.json
- env.d.ts
- diff-staging.test.ts
- stage-changes.test.ts
- eslint.config.mjs
- package.json
- dependencies
- electron.vite.config.ts

## God Nodes (most connected - your core abstractions)
1. `loadRepository()` - 23 edges
2. `GitRef` - 21 edges
3. `react` - 21 edges
4. `loadFilePreview()` - 19 edges
5. `GitFileChange` - 18 edges
6. `RepoPane()` - 16 edges
7. `scripts` - 15 edges
8. `StagingAction` - 14 edges
9. `pushBranch()` - 12 edges
10. `applyStagingAction()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `loadPreview()` --calls--> `loadFilePreview()`  [EXTRACTED]
  tests/diff-staging.test.ts → src/main/git.ts
- `PreviewState` --references--> `FilePreviewResult`  [EXTRACTED]
  src/renderer/src/components/FilePreview.tsx → src/shared/git.ts
- `RepositoryRevisionState` --references--> `GitRef`  [EXTRACTED]
  src/main/git.ts → src/shared/git.ts
- `loadFilePreview()` --calls--> `buildNewFilePreview()`  [EXTRACTED]
  src/main/git.ts → src/main/diff.ts
- `loadFilePreview()` --calls--> `parseUnifiedDiff()`  [EXTRACTED]
  src/main/git.ts → src/main/diff.ts

## Import Cycles
- None detected.

## Communities (20 total, 2 thin omitted)

### Community 0 - "package.json"
Cohesion: 0.09
Nodes (56): applyStagingAction(), changeFor(), checkoutBranch(), commitStagedChanges(), compareBranches(), CONFLICT_CODES, diffSelectionFor(), firstParentOf() (+48 more)

### Community 1 - "devDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, electron@^44.7.2, prettier@^3.9.10, react@^19.3.0, react-dom@^19.3.0, @types/node@^24.19.2, @types/react-dom@^19.3.0, typescript@^5.9.3 (+7 more)

### Community 2 - "shared/git.ts"
Cohesion: 0.07
Nodes (55): @electron-toolkit/preload@^3.0.2, electron, @electron-toolkit/preload, checkoutBranch(), commitChanges(), commitFiles(), FILE_STATUSES, filePreview() (+47 more)

### Community 3 - "electron-builder.yml"
Cohesion: 0.07
Nodes (49): react, CommitAvatar(), CommitAvatarProps, TooltipState, CommitDetails(), CommitDetailsProps, CommitFilesState, CommitPerson() (+41 more)

### Community 4 - "WorkingTree.tsx"
Cohesion: 0.08
Nodes (40): lucide-react, CommitComposer(), FileChangeRow(), FileChangeRowAction, FileChangeRowProps, splitPath(), DiffLine(), FilePreview() (+32 more)

### Community 5 - "shared/git.ts"
Cohesion: 0.06
Nodes (33): appId, appImage, artifactName, asarUnpack, directories, buildResources, dmg, artifactName (+25 more)

### Community 6 - "RepoPane.tsx"
Cohesion: 0.09
Nodes (32): CheckoutBranchOptions, App(), PendingReset, retainValidPanel(), RightPanelState, AppDialog(), AppDialogProps, commitCount() (+24 more)

### Community 7 - "GitRef"
Cohesion: 0.13
Nodes (21): AnchorRect, CommitRefs(), cancelClose(), handleCheckout(), handleMouseEnter(), handleMouseLeave(), openPopover(), scheduleClose() (+13 more)

### Community 8 - "scripts"
Cohesion: 0.13
Nodes (15): scripts, build, build:linux, build:mac, build:unpack, build:win, dev, format (+7 more)

### Community 9 - "compilerOptions"
Cohesion: 0.20
Nodes (9): @electron-toolkit/tsconfig/tsconfig.web.json, compilerOptions, baseUrl, composite, jsx, paths, extends, include (+1 more)

### Community 10 - "tsconfig.node.json"
Cohesion: 0.25
Nodes (7): @electron-toolkit/tsconfig/tsconfig.node.json, compilerOptions, allowImportingTsExtensions, composite, types, extends, include

### Community 11 - "tsconfig.json"
Cohesion: 0.36
Nodes (5): gravatarUrl(), hashCache, K, md5Hex(), SHIFT_AMOUNTS

### Community 14 - "diff-staging.test.ts"
Cohesion: 0.13
Nodes (21): buildNewFilePreview(), buildPartialPatch(), changedLines(), diffFingerprint(), DiffLineSelection, DiffPatchError, linesForDiff(), newStartForHunk() (+13 more)

### Community 15 - "stage-changes.test.ts"
Cohesion: 0.08
Nodes (33): RepositoryError, commit(), git(), newRepo(), newTempDir(), tempRoots, commitAll(), git() (+25 more)

### Community 16 - "eslint.config.mjs"
Cohesion: 0.15
Nodes (12): @electron-toolkit/eslint-config-prettier@^3.0.1, @electron-toolkit/eslint-config-ts@^4.0.0, eslint@^9.39.5, eslint-plugin-react@^7.37.5, eslint-plugin-react-hooks@^7.1.1, eslint-plugin-react-refresh@^0.5.7, @electron-toolkit/eslint-config-prettier, @electron-toolkit/eslint-config-ts (+4 more)

### Community 17 - "package.json"
Cohesion: 0.15
Nodes (12): author, description, electron-builder@^26.15.3, @electron-toolkit/tsconfig@^2.0.0, @types/react@^19.3.0, homepage, main, name (+4 more)

### Community 18 - "dependencies"
Cohesion: 0.20
Nodes (10): dependencies, clsx@^2.1.1, @electron-toolkit/utils@^4.0.0, lucide-react@^1.96.0, simple-git@^4.3.0, @tanstack/react-virtual@^3.15.4, clsx, @electron-toolkit/utils (+2 more)

### Community 19 - "electron.vite.config.ts"
Cohesion: 0.33
Nodes (4): electron-vite@^6.0.0, @vitejs/plugin-react@^6.1.2, electron-vite, @vitejs/plugin-react

## Knowledge Gaps
- **2 isolated node(s):** `@electron-toolkit/tsconfig/tsconfig.node.json`, `@electron-toolkit/tsconfig/tsconfig.web.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 134 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `electron-builder.yml` to `devDependencies`, `shared/git.ts`, `WorkingTree.tsx`, `RepoPane.tsx`, `GitRef`, `package.json`?**
  _High betweenness centrality (0.085) - this node is a cross-community bridge._
- **What connects `@electron-toolkit/tsconfig/tsconfig.node.json`, `@electron-toolkit/tsconfig/tsconfig.web.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.08953418027828192 - nodes in this community are weakly interconnected._
- **Why does `simple-git` connect `dependencies` to `package.json`, `package.json`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Should `devDependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Why does `scripts` connect `scripts` to `package.json`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Should `shared/git.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07033315705975675 - nodes in this community are weakly interconnected._