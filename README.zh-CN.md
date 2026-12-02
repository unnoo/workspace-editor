# Workspace Editor

一个可扩展的浏览器端虚拟文件工作区编辑器。

## 特性

- 树形文件浏览器：创建、删除、重命名、拖拽移动和右键菜单
- 可调整宽度、可收起的文件树，支持持久化 UI 状态
- 基于 CodeMirror 的多 Tab 编辑器
- 受控快照和 baseline 变更追踪
- 支持新增、修改、删除文件的 Diff 视图
- ZIP 导入导出，保留二进制文件和空文件夹
- 全屏、只读、加载状态、状态栏和文件级 activity 状态
- 内置 Markdown、文本、HTML、图片预览，并支持自定义预览渲染器
- 校验问题面板和文件定位
- 可选的持久化工作台
- HTML、CSS、JSON、JavaScript、TypeScript 自动格式化
- 内置中英文界面，默认使用简体中文

## 安装

```bash
npm install workspace-editor
```

要求 Node.js 20 或更高版本，宿主需要 React 18 或更高版本。

## 快速开始

下面的示例使用非受控 active path，并省略了可选的 `baseline`：

```tsx
import { useState } from 'react';
import {
  createWorkspaceSnapshot,
  WorkspaceEditor,
  type WorkspaceSnapshot,
} from 'workspace-editor';
import 'workspace-editor/style.css';

const initialValue = createWorkspaceSnapshot({
  '/README.md': {
    kind: 'text',
    language: 'markdown',
    content: '# Hello',
  },
});

export function Example() {
  const [value, setValue] = useState<WorkspaceSnapshot>(initialValue);

  return <WorkspaceEditor value={value} onChange={setValue} />;
}
```

不传 `baseline` 时，组件会使用首次渲染时的 `value` 作为基准，适合简单的本地编辑场景。

### 保存变更

需要区分未保存变更时，由宿主同时维护当前快照和 baseline，并在保存成功后更新 baseline：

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

### 编辑态和只读态

默认是可编辑态。通过 `readOnly` 切换到只读态：

```tsx
<WorkspaceEditor
  value={value}
  readOnly={isPreviewMode}
  onChange={setValue}
/>
```

只读态会禁用代码编辑、格式化、文件树写操作、ZIP 导入和保存，但保留文件查看、预览、Diff、ZIP 导出和全屏。只读态不需要传 `onChange` 或 `onSave`。

### 国际化

内置语言是 `zh-CN` 和 `en-US`，默认使用 `zh-CN`。`messages` 可以覆盖单个界面文案：

```tsx
<WorkspaceEditor
  value={value}
  locale="en-US"
  messages={{ save: 'Save draft' }}
  onChange={setValue}
/>
```

### 主题

通过 `theme` 切换编辑器主题，默认是亮色：

```tsx
<WorkspaceEditor
  value={value}
  theme={isDarkMode ? 'dark' : 'light'}
  onChange={setValue}
/>
```

暗色主题会同步应用到编辑器、文件树、Tab、Diff、预览面板和工具栏。

### 格式化

默认支持 HTML、CSS、JSON、JavaScript 和 TypeScript。支持格式化的文件首次打开时会自动格式化，但这不会被标记为用户修改；用户继续编辑后才会显示未保存状态。

```tsx
<WorkspaceEditor
  value={value}
  formatOnOpen
  formatOnSave
  onChange={setValue}
  onSave={saveWorkspace}
/>
```

设置 `formatOnOpen={false}` 可以保留原始内容。设置 `formatter={false}` 可以禁用格式化，也可以传入自定义 `WorkspaceFormatter`。异步格式化结果只会在源内容未变化时写回。

### 变更状态

组件使用 `value` 和 `baseline` 比较文件内容：

- `A`：当前快照新增文件
- `M`：文件内容或类型发生变化
- `D`：基准快照中的文件已被删除
- 文件夹上的蓝点：其子文件存在变更

### 持久化工作台

需要由适配器负责加载和保存时使用 `WorkspaceWorkbench`。版本选择器默认隐藏：

```tsx
import { WorkspaceWorkbench } from 'workspace-editor';

<WorkspaceWorkbench
  adapter={{
    listRevisions: () => api.listRevisions(),
    load: (revisionId) => api.loadWorkspace(revisionId),
    save: (snapshot, options) => api.saveWorkspace(snapshot, options),
  }}
  showRevisionSelector
  editorProps={{ title: '项目文件' }}
/>;
```

普通持久化流程可以省略 `showRevisionSelector`。如果宿主已经负责加载和保存，直接使用 `WorkspaceEditor`。

## WorkspaceEditor 属性

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `value` | `WorkspaceSnapshot` | 必填 | 当前工作区快照 |
| `baseline` | `WorkspaceSnapshot` | 首次 `value` | 变更比较基准，用于计算新增、修改和删除状态 |
| `activePath` | `WorkspacePath \| null` | 非受控 | 受控当前文件路径 |
| `defaultActivePath` | `WorkspacePath \| null` | 第一个文本文件 | 非受控模式下的初始文件 |
| `readOnly` | `boolean` | `false` | 禁用编辑、格式化、文件操作、导入和保存 |
| `theme` | `'light' \| 'dark'` | `'light'` | 编辑器主题 |
| `loading` | `boolean` | `false` | 显示加载状态 |
| `className` | `string` | - | 添加到编辑器根节点的 class |
| `height` | `number \| string` | `640` | 编辑器高度 |
| `title` | `string` | 内置文案 | 编辑器无障碍名称和标题 |
| `locale` | `'zh-CN' \| 'en-US'` | `'zh-CN'` | 内置界面语言 |
| `messages` | `Partial<WorkspaceEditorMessages>` | - | 覆盖界面文案 |
| `fileName` | `string` | `'workspace.zip'` | 导出 ZIP 的文件名 |
| `codec` | `WorkspaceCodec` | ZIP codec | ZIP 导入导出编解码器 |
| `commands` | `WorkspaceCommand[]` | `[]` | 宿主自定义命令 |
| `validators` | `WorkspaceValidator[]` | `[]` | 工作区校验器。保存前先运行，任一问题为 `severity: 'error'` 时取消保存 |
| `validateOnChange` | `boolean` | `false` | 每次修改都重新校验；问题显示在文件树节点和当前文件顶部，存在错误时禁用保存 |
| `protectedPaths` | `WorkspacePath[]` | `[]` | 不能删除、重命名或移动的路径，包含它们的文件夹同样受保护 |
| `allowArchiveImport` | `boolean` | `true` | 是否显示用 ZIP 替换整个工作区的工具栏按钮 |
| `aside` | `ReactNode` | - | 渲染在编辑区右侧的面板，例如片段选择器 |
| `handleRef` | `Ref<WorkspaceEditorHandle>` | - | 命令式接口：`insertText(text)` 在当前文本文件光标处插入，`openPath(path)` 打开文件 |
| `formatter` | `WorkspaceFormatter \| false` | Prettier formatter | 自定义格式化器或禁用格式化 |
| `formatOnOpen` | `boolean` | `true` | 打开支持格式化的文件时自动格式化 |
| `formatOnSave` | `boolean` | `false` | 保存前格式化当前文件 |
| `fileActivities` | `Partial<Record<WorkspacePath, WorkspaceFileActivity>>` | `{}` | 展示文件级加载、保存或错误状态 |
| `previewRenderer` | `WorkspacePreviewRenderer` | 内置 renderer | 自定义预览渲染器 |
| `defaultShowPreview` | `boolean` | `false` | 是否默认打开预览面板 |
| `stateStorageKey` | `string` | - | 持久化文件树宽度、收起状态和预览开关 |
| `onChange` | `(snapshot) => void` | - | 当前快照变化时调用 |
| `onSave` | `(snapshot) => void \| Promise<void>` | - | 用户触发保存时调用 |
| `onActivePathChange` | `(path) => void` | - | 当前文件变化时调用 |
| `onError` | `(error) => void` | - | 导入、导出、格式化或校验出错时调用 |

## 其它 API

- `WorkspaceValidator`：接入业务校验
- `WorkspaceCodec`：接入其它导入导出格式
- `WorkspacePersistenceAdapter`：接入加载和保存
- `WorkspaceCommand`：接入发布、提交等宿主命令
- `WorkspacePreviewRenderer`：接入运行时或二进制预览
- `zipWorkspaceCodec`：独立使用 ZIP 编解码器
- `createZipWorkspaceCodec({ maxEntries, maxTotalBytes, ignore })`：带上限的 ZIP 编解码器（默认 1000 个条目、解压后 25 MiB）

```ts
import { zipWorkspaceCodec } from 'workspace-editor/codecs';

const snapshot = await zipWorkspaceCodec.decode(file);
const archive = await zipWorkspaceCodec.encode(snapshot);
```

## 样式

组件样式不依赖 UI 组件库，使用时显式引入：

```ts
import 'workspace-editor/style.css';
```

样式使用 `workspace-editor` 命名空间，不会重置宿主页面的 `body`、按钮或输入框。主题变量只挂在编辑器根节点上，脱离 DOM 的 Portal 菜单会在自身节点上使用同一组变量，因此不会污染宿主的 `:root`。

内置 Markdown 预览是轻量渲染器，不是完整的 CommonMark 实现。YAML frontmatter 显示为字段列表；指向工作区文件的相对链接在编辑器内打开（目标不存在时标出），外部链接在新标签页打开并带 `noopener noreferrer`。如果需要完整 Markdown 语法或代码高亮，请通过 `previewRenderer` 接入。HTML 预览运行在 `sandbox=""` 的 iframe 中，脚本、表单和弹窗均被禁用。

## 本地开发

```bash
npm install
npm run dev
npm run typecheck
npm run lint
npm run build
npm run pack:check
```

详细架构说明参见 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)。

## License

MIT
