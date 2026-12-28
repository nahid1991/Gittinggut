import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildFileTree, type FileTreeNode } from '../src/renderer/src/lib/fileTree.ts'
import type { GitFileChange } from '../src/shared/git.ts'

function change(path: string, status: GitFileChange['status'] = 'modified'): GitFileChange {
  return { path, oldPath: null, status }
}

/** Compact shape for assertions: directories as `{ name: children }`, files as basenames. */
function shape(nodes: FileTreeNode[]): unknown[] {
  return nodes.map((node) =>
    node.kind === 'directory' ? { [node.name]: shape(node.children) } : node.name
  )
}

test('groups files into folders, directories first and names sorted', () => {
  const tree = buildFileTree([
    change('src/main/index.ts'),
    change('src/main/git.ts'),
    change('src/renderer/App.tsx'),
    change('README.md'),
    change('docs/guide.pdf')
  ])

  assert.deepEqual(shape(tree), [
    { docs: ['guide.pdf'] },
    { src: [{ main: ['git.ts', 'index.ts'] }, { renderer: ['App.tsx'] }] },
    'README.md'
  ])
})

test('counts files in each directory, including nested ones', () => {
  const tree = buildFileTree([
    change('src/main/git.ts'),
    change('src/renderer/src/components/WorkingTree.tsx'),
    change('src/renderer/src/lib/fileTree.ts'),
    change('src/renderer/src/lib/deep/tree.ts')
  ])

  const src = tree[0]
  assert.equal(src.kind, 'directory')
  if (src.kind !== 'directory') return

  assert.equal(src.fileCount, 4)
  const renderer = src.children.find((child) => child.name === 'renderer')
  assert.ok(renderer && renderer.kind === 'directory')
  if (renderer?.kind === 'directory') {
    assert.equal(renderer.fileCount, 3)
    const nested = renderer.children.find((child) => child.name === 'src')
    assert.ok(nested && nested.kind === 'directory')
    if (nested?.kind === 'directory') assert.equal(nested.fileCount, 3)
  }
})

test('keeps the change (status and oldPath) on every leaf', () => {
  const renamed: GitFileChange = {
    path: 'src/components/New.tsx',
    oldPath: 'src/components/Old.tsx',
    status: 'renamed'
  }
  const tree = buildFileTree([renamed])

  const src = tree[0]
  assert.equal(src.kind, 'directory')
  if (src.kind === 'directory') {
    const components = src.children[0]
    assert.equal(components.kind, 'directory')
    if (components.kind === 'directory') {
      const leaf = components.children[0]
      assert.equal(leaf.kind, 'file')
      if (leaf.kind === 'file') {
        assert.equal(leaf.name, 'New.tsx')
        assert.equal(leaf.change, renamed)
      }
    }
  }
})

test('handles empty input, root files and unusual names', () => {
  assert.deepEqual(buildFileTree([]), [])

  const tree = buildFileTree([
    change('a b/file name.txt', 'untracked'),
    change('file with spaces.txt', 'untracked')
  ])

  assert.deepEqual(shape(tree), [{ 'a b': ['file name.txt'] }, 'file with spaces.txt'])
})

test('does not mutate the order of the input list', () => {
  const changes = [change('b.txt'), change('a.txt'), change('dir/z.txt'), change('dir/a.txt')]
  buildFileTree(changes)
  assert.deepEqual(
    changes.map((item) => item.path),
    ['b.txt', 'a.txt', 'dir/z.txt', 'dir/a.txt']
  )
})
