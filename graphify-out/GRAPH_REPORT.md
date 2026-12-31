# Graph Report - Gitkraken clone  (2026-12-31)

## Corpus Check
- 60 files · ~32,176 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: (none) 3)

## Summary
- 486 nodes · 1144 edges · 16 communities (14 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 8 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `424062b3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- package.json
- main/git.ts
- CommitGraph.tsx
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

## God Nodes (most connected - your core abstractions)
1. `GitRef` - 21 edges
2. `loadFilePreview()` - 19 edges
3. `loadRepository()` - 19 edges
4. `react` - 19 edges
5. `GitFileChange` - 18 edges
6. `RepoPane()` - 15 edges
7. `scripts` - 15 edges
8. `StagingAction` - 14 edges
9. `FilePreviewTarget` - 12 edges
10. `applyStagingAction()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `loadPreview()` --calls--> `loadFilePreview()`  [EXTRACTED]
  tests/diff-staging.test.ts → src/main/git.ts
- `CheckoutBranchOptions` --references--> `SoftResetPrompt`  [EXTRACTED]
  src/main/git.ts → src/shared/git.ts
- `PreviewState` --references--> `FilePreviewResult`  [EXTRACTED]
  src/renderer/src/components/FilePreview.tsx → src/shared/git.ts
- `RepoPane()` --calls--> `FilePreview()`  [EXTRACTED]
  src/renderer/src/components/RepoPane.tsx → src/renderer/src/components/FilePreview.tsx
- `FileChangeRowProps` --references--> `GitFileChange`  [EXTRACTED]
  src/renderer/src/components/FileChangeRow.tsx → src/shared/git.ts

## Import Cycles
- None detected.

## Communities (16 total, 2 thin omitted)

### Community 0 - "package.json"
Cohesion: 0.07
Nodes (64): applyStagingAction(), changeFor(), checkoutBranch(), CheckoutBranchOptions, commitStagedChanges(), compareBranches(), CONFLICT_CODES, diffSelectionFor() (+56 more)

### Community 1 - "main/git.ts"
Cohesion: 0.05
Nodes (53): author, dependencies, clsx@^2.1.1, @electron-toolkit/utils@^4.0.0, simple-git@^4.3.0, @tanstack/react-virtual@^3.15.4, description, devDependencies (+45 more)

### Community 2 - "CommitGraph.tsx"
Cohesion: 0.12
Nodes (26): @electron-toolkit/preload@^3.0.2, @electron-toolkit/preload, RepositoryRevisionState, api, Window, CHECKOUT_BRANCH_CHANNEL, CheckoutBranchResult, COMMIT_CHANGES_CHANNEL (+18 more)

### Community 3 - "electron-builder.yml"
Cohesion: 0.09
Nodes (37): lucide-react@^1.96.0, lucide-react, CommitAvatar(), CommitAvatarProps, TooltipState, CommitDetails(), CommitFilesState, CommitPerson() (+29 more)

### Community 4 - "WorkingTree.tsx"
Cohesion: 0.07
Nodes (46): CommitComposer(), CommitDetailsProps, FileChangeRow(), FileChangeRowAction, FileChangeRowProps, splitPath(), DiffLine(), FilePreview() (+38 more)

### Community 5 - "shared/git.ts"
Cohesion: 0.06
Nodes (33): appId, appImage, artifactName, asarUnpack, directories, buildResources, dmg, artifactName (+25 more)

### Community 6 - "RepoPane.tsx"
Cohesion: 0.09
Nodes (32): react, App(), PendingSoftReset, retainValidPanel(), RightPanelState, CommitComposerProps, CommitGraph(), CommitGraphProps (+24 more)

### Community 7 - "GitRef"
Cohesion: 0.13
Nodes (22): AnchorRect, CommitRefs(), cancelClose(), handleCheckout(), handleMouseEnter(), handleMouseLeave(), openPopover(), scheduleClose() (+14 more)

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
Cohesion: 0.14
Nodes (20): buildNewFilePreview(), buildPartialPatch(), changedLines(), diffFingerprint(), DiffLineSelection, DiffPatchError, linesForDiff(), newStartForHunk() (+12 more)

### Community 15 - "stage-changes.test.ts"
Cohesion: 0.09
Nodes (25): isBinaryBlob(), commit(), git(), newRepo(), newTempDir(), tempRoots, commitAll(), git() (+17 more)

## Knowledge Gaps
- **2 isolated node(s):** `@electron-toolkit/tsconfig/tsconfig.node.json`, `@electron-toolkit/tsconfig/tsconfig.web.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 128 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `RepoPane.tsx` to `main/git.ts`, `electron-builder.yml`, `WorkingTree.tsx`, `GitRef`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **What connects `@electron-toolkit/tsconfig/tsconfig.node.json`, `@electron-toolkit/tsconfig/tsconfig.web.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.07203751065643649 - nodes in this community are weakly interconnected._
- **Why does `simple-git` connect `main/git.ts` to `package.json`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Should `main/git.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05263157894736842 - nodes in this community are weakly interconnected._
- **Why does `scripts` connect `scripts` to `main/git.ts`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Should `CommitGraph.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11822660098522167 - nodes in this community are weakly interconnected._