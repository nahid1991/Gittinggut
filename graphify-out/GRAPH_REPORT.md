# Graph Report - Gitkraken clone  (2026-12-29)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 411 nodes · 912 edges · 14 communities (12 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 6 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3faf4b00`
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

## God Nodes (most connected - your core abstractions)
1. `GitRef` - 20 edges
2. `loadFilePreview()` - 17 edges
3. `react` - 17 edges
4. `GitFileChange` - 16 edges
5. `loadRepository()` - 15 edges
6. `scripts` - 15 edges
7. `RepoPane()` - 13 edges
8. `CommitRefs()` - 12 edges
9. `FilePreviewTarget` - 11 edges
10. `CommitGraph()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `FileTreeFile` --references--> `GitFileChange`  [EXTRACTED]
  src/renderer/src/lib/fileTree.ts → src/shared/git.ts
- `FileChangeRowProps` --references--> `GitFileChange`  [EXTRACTED]
  src/renderer/src/components/FileChangeRow.tsx → src/shared/git.ts
- `CommitRowProps` --references--> `GitRef`  [EXTRACTED]
  src/renderer/src/components/CommitRow.tsx → src/shared/git.ts
- `CommitDetailsProps` --references--> `FilePreviewTarget`  [EXTRACTED]
  src/renderer/src/components/CommitDetails.tsx → src/shared/git.ts
- `RefChipProps` --references--> `GitRef`  [EXTRACTED]
  src/renderer/src/components/RefChip.tsx → src/shared/git.ts

## Import Cycles
- None detected.

## Communities (14 total, 2 thin omitted)

### Community 0 - "package.json"
Cohesion: 0.06
Nodes (59): buildNewFilePreview(), changeFor(), checkoutBranch(), CONFLICT_CODES, firstParentOf(), gitFor(), isBinaryBlob(), isFormatOnlyChange() (+51 more)

### Community 1 - "main/git.ts"
Cohesion: 0.05
Nodes (53): author, dependencies, clsx@^2.1.1, @electron-toolkit/utils@^4.0.0, lucide-react@^1.96.0, simple-git@^4.3.0, @tanstack/react-virtual@^3.15.4, description (+45 more)

### Community 2 - "CommitGraph.tsx"
Cohesion: 0.08
Nodes (42): @electron-toolkit/preload@^3.0.2, electron, @electron-toolkit/preload, checkoutBranch(), commitFiles(), FILE_STATUSES, filePreview(), isFilePreviewTarget() (+34 more)

### Community 3 - "electron-builder.yml"
Cohesion: 0.09
Nodes (36): react, CommitAvatar(), CommitAvatarProps, TooltipState, CommitDetails(), CommitDetailsProps, CommitFilesState, CommitPerson() (+28 more)

### Community 4 - "WorkingTree.tsx"
Cohesion: 0.12
Nodes (27): lucide-react, FileChangeRow(), FileChangeRowProps, splitPath(), DirectoryNode(), DirectoryNodeProps, FileSection(), FileSectionProps (+19 more)

### Community 5 - "shared/git.ts"
Cohesion: 0.06
Nodes (33): appId, appImage, artifactName, asarUnpack, directories, buildResources, dmg, artifactName (+25 more)

### Community 6 - "RepoPane.tsx"
Cohesion: 0.12
Nodes (24): App(), retainValidPanel(), RightPanelState, CommitGraph(), CommitGraphProps, groupRefsByCommit(), KIND_ORDER, NO_REFS (+16 more)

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

## Knowledge Gaps
- **2 isolated node(s):** `@electron-toolkit/tsconfig/tsconfig.node.json`, `@electron-toolkit/tsconfig/tsconfig.web.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 116 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `electron-builder.yml` to `main/git.ts`, `CommitGraph.tsx`, `WorkingTree.tsx`, `RepoPane.tsx`, `GitRef`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **What connects `@electron-toolkit/tsconfig/tsconfig.node.json`, `@electron-toolkit/tsconfig/tsconfig.web.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06342342342342343 - nodes in this community are weakly interconnected._
- **Why does `simple-git` connect `main/git.ts` to `package.json`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Should `main/git.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05200501253132832 - nodes in this community are weakly interconnected._
- **Why does `scripts` connect `scripts` to `main/git.ts`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Should `CommitGraph.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07764705882352942 - nodes in this community are weakly interconnected._