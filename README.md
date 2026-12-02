# Workspace Editor

An extensible browser editor for virtual file collections.

## Features

- Hierarchical file explorer with create, delete, rename, drag-and-drop moves and context menus
- Resizable and collapsible explorer with optional persisted UI state
- Multi-tab CodeMirror editor with common language modes
- Controlled snapshots with baseline change tracking
- Diff viewer with added, modified and deleted file states
- ZIP import and export with binary and empty-folder preservation
- Fullscreen, read-only, loading, status bar and per-file activity states
- Built-in Markdown, text, HTML and image preview with a custom renderer extension
- Validation problems panel with file navigation
- Optional persistence workbench backed by a host adapter
- Automatic and on-demand formatting for HTML, CSS, JSON, JavaScript and TypeScript
- Built-in Chinese and English UI, with Chinese as the default

## Install

```bash
npm install workspace-editor
```

Node.js 20 or newer and React 18 or newer are required.

## Quick start

The smallest setup can omit the optional `baseline`:

```tsx
import { useState } from 'react';
import {
  WorkspaceEditor,
  createWorkspaceSnapshot,
  type WorkspaceSnapshot,
} from 'workspace-editor';
import 'workspace-editor/style.css';

const initialValue = createWorkspaceSnapshot({
  '/README.md': {
    kind: 'text',
    content: '# Hello',
    language: 'markdown',
  },
});

export function Example() {
  const [value, setValue] = useState<WorkspaceSnapshot>(initialValue);

  return <WorkspaceEditor value={value} onChange={setValue} />;
}
```

When `baseline` is omitted, the first `value` is used as the comparison baseline, which is convenient for simple local editing.

### Saving changes

Hosts that need unsaved-state tracking should keep both the current snapshot and the baseline, then update the baseline after a successful save:

```tsx
const [value, setValue] = useState(initialValue);
const [baseline, setBaseline] = useState(initialValue);

<WorkspaceEditor
  value={value}
  baseline={baseline}
  onChange={setValue}
  onSave={async (current) => {
    await saveWorkspace(current);
    setBaseline(current);
  }}
/>;
```

### Editable and read-only modes

The default is editable. Set `readOnly` to create a viewing experience:

```tsx
<WorkspaceEditor
  value={value}
  readOnly={isPreviewMode}
  onChange={setValue}
/>
```

Read-only mode disables code editing, formatting, file-tree mutations, ZIP import and save. Viewing, preview, Diff, ZIP export and fullscreen remain available. A read-only host does not need to provide `onChange` or `onSave`.

### Localization

The built-in locales are `zh-CN` and `en-US`; the default is `zh-CN`. Use `messages` to override individual labels:

```tsx
<WorkspaceEditor
  value={value}
  locale="en-US"
  messages={{ save: 'Save draft' }}
  onChange={setValue}
/>
```

### Theme

Use `theme` to switch the editor theme. The default is light:

```tsx
<WorkspaceEditor
  value={value}
  theme={isDarkMode ? 'dark' : 'light'}
  onChange={setValue}
/>
```

Dark mode applies to the editor, explorer, tabs, Diff, preview panel and toolbar.

### Formatting

HTML, CSS, JSON, JavaScript and TypeScript files are formatted automatically when opened by default. This initial normalization is not treated as a user change; the file becomes modified only after the user edits it.

```tsx
<WorkspaceEditor
  value={value}
  formatOnOpen
  formatOnSave
  onChange={setValue}
  onSave={saveWorkspace}
/>
```

Set `formatOnOpen={false}` to keep original content. Set `formatter={false}` to disable formatting, or pass a custom `WorkspaceFormatter`. Async formatting results are applied only while the source content is unchanged.

### Change states

The editor compares `value` with `baseline`:

- `A`: file added to the current snapshot
- `M`: file content or type changed
- `D`: file removed from the baseline snapshot
- Blue dot on a folder: one of its descendants has changes

### Persistence workbench

Use `WorkspaceWorkbench` when a host adapter should own loading and saving. The revision selector is hidden by default:

```tsx
import { WorkspaceWorkbench } from 'workspace-editor';

<WorkspaceWorkbench
  adapter={{
    listRevisions: () => api.listRevisions(),
    load: (revisionId) => api.loadWorkspace(revisionId),
    save: (snapshot, options) => api.saveWorkspace(snapshot, options),
  }}
  showRevisionSelector
  editorProps={{ title: 'Project files' }}
/>;
```

Omit `showRevisionSelector` for a normal persistence workflow. Use `WorkspaceEditor` directly when the host already owns loading and saving.

## WorkspaceEditor props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `value` | `WorkspaceSnapshot` | Required | Current workspace snapshot |
| `baseline` | `WorkspaceSnapshot` | First `value` | Comparison baseline for added, modified and deleted states |
| `activePath` | `WorkspacePath \| null` | Uncontrolled | Controlled active file path |
| `defaultActivePath` | `WorkspacePath \| null` | First text file | Initial file in uncontrolled mode |
| `readOnly` | `boolean` | `false` | Disable editing, formatting, file mutations, import and save |
| `theme` | `'light' \| 'dark'` | `'light'` | Editor theme |
| `loading` | `boolean` | `false` | Show the loading state |
| `className` | `string` | - | Class added to the editor root |
| `height` | `number \| string` | `640` | Editor height |
| `title` | `string` | Built-in label | Accessible editor name and title |
| `locale` | `'zh-CN' \| 'en-US'` | `'zh-CN'` | Built-in UI locale |
| `messages` | `Partial<WorkspaceEditorMessages>` | - | Override UI labels |
| `fileName` | `string` | `'workspace.zip'` | Exported ZIP file name |
| `codec` | `WorkspaceCodec` | ZIP codec | Import and export codec |
| `commands` | `WorkspaceCommand[]` | `[]` | Host-defined commands |
| `validators` | `WorkspaceValidator[]` | `[]` | Workspace validators. Save runs them first and is cancelled when any issue has `severity: 'error'` |
| `validateOnChange` | `boolean` | `false` | Re-run validators on every change; issues appear on tree nodes and above the active file, and save is disabled while errors exist |
| `protectedPaths` | `WorkspacePath[]` | `[]` | Paths that cannot be deleted, renamed or moved, including the folders that contain them |
| `allowArchiveImport` | `boolean` | `true` | Show the toolbar button that replaces the workspace with a ZIP archive |
| `aside` | `ReactNode` | - | Panel rendered to the right of the editor, for example a snippet picker |
| `handleRef` | `Ref<WorkspaceEditorHandle>` | - | Imperative access: `insertText(text)` at the cursor of the active text file, `openPath(path)` |
| `formatter` | `WorkspaceFormatter \| false` | Prettier formatter | Custom formatter or formatting opt-out |
| `formatOnOpen` | `boolean` | `true` | Format supported files when opened |
| `formatOnSave` | `boolean` | `false` | Format the active file before saving |
| `fileActivities` | `Partial<Record<WorkspacePath, WorkspaceFileActivity>>` | `{}` | Per-file loading, saving or error state |
| `previewRenderer` | `WorkspacePreviewRenderer` | Built-in renderer | Custom preview renderer |
| `defaultShowPreview` | `boolean` | `false` | Open the preview panel by default |
| `stateStorageKey` | `string` | - | Persist explorer width, collapsed state and preview visibility |
| `onChange` | `(snapshot) => void` | - | Called when the current snapshot changes |
| `onSave` | `(snapshot) => void \| Promise<void>` | - | Called when the user saves |
| `onActivePathChange` | `(path) => void` | - | Called when the active file changes |
| `onError` | `(error) => void` | - | Called for import, export, formatting or validation errors |

## Other APIs

- `WorkspaceValidator`: connect domain validation
- `WorkspaceCodec`: connect other import and export formats
- `WorkspacePersistenceAdapter`: connect loading and saving
- `WorkspaceCommand`: connect host actions such as publish or submit
- `WorkspacePreviewRenderer`: connect runtime or binary previews
- `zipWorkspaceCodec`: use the ZIP codec independently
- `createZipWorkspaceCodec({ maxEntries, maxTotalBytes, ignore })`: ZIP codec with limits (defaults 1000 entries, 25 MiB uncompressed)

```ts
import { zipWorkspaceCodec } from 'workspace-editor/codecs';

const snapshot = await zipWorkspaceCodec.decode(file);
const archive = await zipWorkspaceCodec.encode(snapshot);
```

## Styling

Styles are framework-independent and should be imported explicitly:

```ts
import 'workspace-editor/style.css';
```

Selectors use the `workspace-editor` namespace and do not reset host `body`, buttons or inputs. Theme variables are scoped to the editor root; the detached Portal menu receives the same variables locally.

The built-in Markdown preview is a lightweight renderer rather than a complete CommonMark implementation. It shows YAML frontmatter as a field list, opens relative links to workspace files inside the editor (missing targets are marked), and opens external links in a new tab with `noopener noreferrer`. Use `previewRenderer` for full Markdown syntax or syntax highlighting. HTML preview runs in an iframe with `sandbox=""`, so scripts, forms and popups are disabled.

## Development

```bash
npm install
npm run dev
npm run typecheck
npm run lint
npm run build
npm run pack:check
```

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for package boundaries and design decisions.

## License

MIT
