# Graph Report - Gitkraken clone  (2026-12-29)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 326 nodes · 672 edges · 13 communities (11 shown, 2 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 4 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4e31900b`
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

## God Nodes (most connected - your core abstractions)
1. `GitRef` - 18 edges
2. `scripts` - 15 edges
3. `GitFileChange` - 13 edges
4. `loadRepository()` - 13 edges
5. `react` - 12 edges
6. `CommitGraph()` - 11 edges
7. `CommitRefs()` - 11 edges
8. `RepoSnapshot` - 9 edges
9. `checkoutBranch()` - 9 edges
10. `RefChip()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `CommitRefsPopoverProps` --references--> `GitRef`  [EXTRACTED]
  src/renderer/src/components/CommitRefs.tsx → src/shared/git.ts
- `FileTreeFile` --references--> `GitFileChange`  [EXTRACTED]
  src/renderer/src/lib/fileTree.ts → src/shared/git.ts
- `CommitRowProps` --references--> `GitRef`  [EXTRACTED]
  src/renderer/src/components/CommitRow.tsx → src/shared/git.ts
- `CommitDetailsProps` --references--> `GitCommit`  [EXTRACTED]
  src/renderer/src/components/CommitDetails.tsx → src/shared/git.ts
- `RefChipProps` --references--> `GitRef`  [EXTRACTED]
  src/renderer/src/components/RefChip.tsx → src/shared/git.ts

## Import Cycles
- None detected.

## Communities (13 total, 2 thin omitted)

### Community 0 - "package.json"
Cohesion: 0.05
Nodes (53): author, dependencies, clsx@^2.1.1, @electron-toolkit/utils@^4.0.0, lucide-react@^1.96.0, simple-git@^4.3.0, @tanstack/react-virtual@^3.15.4, description (+45 more)

### Community 1 - "main/git.ts"
Cohesion: 0.08
Nodes (33): changeFor(), checkoutBranch(), CONFLICT_CODES, gitFor(), isUnbornRepositoryError(), loadCommitFiles(), loadRepository(), localBranchExists() (+25 more)

### Community 2 - "CommitGraph.tsx"
Cohesion: 0.12
Nodes (30): CommitDetails(), CommitDetailsProps, CommitFilesState, CommitPerson(), CommitPersonProps, initialsFor(), KIND_ORDER, NO_REFS (+22 more)

### Community 3 - "electron-builder.yml"
Cohesion: 0.06
Nodes (33): appId, appImage, artifactName, asarUnpack, directories, buildResources, dmg, artifactName (+25 more)

### Community 4 - "WorkingTree.tsx"
Cohesion: 0.13
Nodes (25): lucide-react, FileChangeRow(), splitPath(), DirectoryNode(), DirectoryNodeProps, FileSection(), FileSectionProps, FileTree() (+17 more)

### Community 5 - "shared/git.ts"
Cohesion: 0.15
Nodes (21): @electron-toolkit/preload@^3.0.2, electron, @electron-toolkit/preload, checkoutBranch(), commitFiles(), openRepository(), refreshRepository(), repositoryErrorResult() (+13 more)

### Community 6 - "RepoPane.tsx"
Cohesion: 0.13
Nodes (19): react, App(), retainValidPanel(), RightPanelState, CommitGraph(), CommitGraphProps, groupRefsByCommit(), RepoPane() (+11 more)

### Community 7 - "GitRef"
Cohesion: 0.15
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

## Knowledge Gaps
- **2 isolated node(s):** `@electron-toolkit/tsconfig/tsconfig.node.json`, `@electron-toolkit/tsconfig/tsconfig.web.json`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 95 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `RepoPane.tsx` to `package.json`, `CommitGraph.tsx`, `WorkingTree.tsx`, `GitRef`?**
  _High betweenness centrality (0.092) - this node is a cross-community bridge._
- **What connects `@electron-toolkit/tsconfig/tsconfig.node.json`, `@electron-toolkit/tsconfig/tsconfig.web.json` to the rest of the system?**
  _2 weakly-connected nodes found - possible missing edges._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05200501253132832 - nodes in this community are weakly interconnected._
- **Why does `scripts` connect `scripts` to `package.json`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **Should `main/git.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08333333333333333 - nodes in this community are weakly interconnected._
- **Why does `simple-git` connect `package.json` to `main/git.ts`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `CommitGraph.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12233285917496443 - nodes in this community are weakly interconnected._