import { createContext, useContext } from 'react';

export type WorkspaceEditorLocale = 'zh-CN' | 'en-US';

export interface WorkspaceEditorMessages {
  workspaceTitle: string;
  upToDate: string;
  changed(count: number): string;
  validateWorkspace: string;
  togglePreview: string;
  changes: string;
  downloadZip: string;
  importZip: string;
  enterFullscreen: string;
  exitFullscreen: string;
  save: string;
  saving: string;
  formatDocument: string;
  formatting: string;
  files: string;
  expandExplorer: string;
  collapseExplorer: string;
  resizeExplorer: string;
  newFile: string;
  newFolder: string;
  noFiles: string;
  binaryFile: string;
  bytes(count: number): string;
  preview: string;
  loadingWorkspace: string;
  savingWorkspace: string;
  unsavedChanges: string;
  saved: string;
  noFileSelected: string;
  entries(count: number): string;
  problems(count: number): string;
  problemsTitle: string;
  createFile: string;
  createFolder: string;
  fileName: string;
  folderName: string;
  create: string;
  rename: string;
  newName: string;
  cancel: string;
  confirm: string;
  delete: string;
  deleteConfirm(name: string): string;
  pathExists(path: string): string;
  invalidName: string;
  actionsFor(name: string): string;
  changedStatus: string;
  containsChanges: string;
  scrollTabsLeft: string;
  scrollTabsRight: string;
  openFiles: string;
  closeFile(path: string): string;
  selectTextFile: string;
  noChanges: string;
  changedFiles(count: number): string;
  openFile: string;
  binaryChanged: string;
  checking: string;
  issueCount(count: number): string;
  noProblems: string;
  closeProblems: string;
  validationResults: string;
  previewUnavailable: string;
  workspacePreview: string;
  previewFile(path: string): string;
  binarySize(count: number): string;
  selectPreviewFile: string;
  revision: string;
  latest: string;
  refreshRevisions: string;
  protectedPath(path: string): string;
  fileIssues(count: number): string;
  saveBlocked(count: number): string;
  workspaceChangedDuringSave: string;
}

const zhCN: WorkspaceEditorMessages = {
  workspaceTitle: '工作区',
  upToDate: '已同步',
  changed: (count) => `${count} 项变更`,
  validateWorkspace: '校验工作区',
  togglePreview: '切换预览',
  changes: '查看变更',
  downloadZip: '下载 ZIP',
  importZip: '导入 ZIP',
  enterFullscreen: '进入全屏',
  exitFullscreen: '退出全屏',
  save: '保存',
  saving: '保存中...',
  formatDocument: '格式化文档',
  formatting: '格式化中...',
  files: '文件',
  expandExplorer: '展开文件浏览器',
  collapseExplorer: '收起文件浏览器',
  resizeExplorer: '调整文件浏览器宽度',
  newFile: '新建文件',
  newFolder: '新建文件夹',
  noFiles: '暂无文件',
  binaryFile: '二进制文件',
  bytes: (count) => `${count.toLocaleString()} 字节`,
  preview: '预览',
  loadingWorkspace: '正在加载工作区',
  savingWorkspace: '正在保存工作区',
  unsavedChanges: '有未保存的变更',
  saved: '已保存',
  noFileSelected: '未选择文件',
  entries: (count) => `${count} 项`,
  problems: (count) => `${count} 个问题`,
  problemsTitle: '问题',
  createFile: '新建文件',
  createFolder: '新建文件夹',
  fileName: '文件名',
  folderName: '文件夹名',
  create: '创建',
  rename: '重命名',
  newName: '新名称',
  cancel: '取消',
  confirm: '确认',
  delete: '删除',
  deleteConfirm: (name) => `确定删除“${name}”及其全部内容吗？`,
  pathExists: (path) => `路径已存在：${path}`,
  invalidName: '名称不能包含路径分隔符。',
  actionsFor: (name) => `${name} 的操作`,
  changedStatus: '已变更',
  containsChanges: '包含变更',
  scrollTabsLeft: '向左滚动标签页',
  scrollTabsRight: '向右滚动标签页',
  openFiles: '已打开的文件',
  closeFile: (path) => `关闭 ${path}`,
  selectTextFile: '请选择要编辑的文本文件',
  noChanges: '暂无变更',
  changedFiles: (count) => `${count} 个变更文件`,
  openFile: '打开文件',
  binaryChanged: '二进制文件已变更',
  checking: '检查中...',
  issueCount: (count) => `${count} 个问题`,
  noProblems: '未发现问题',
  closeProblems: '关闭问题面板',
  validationResults: '校验结果',
  previewUnavailable: '无法预览',
  workspacePreview: '工作区预览',
  previewFile: (path) => `预览 ${path}`,
  binarySize: (count) => `${count.toLocaleString()} 字节的二进制文件`,
  selectPreviewFile: '请选择要预览的文件',
  revision: '版本',
  latest: '最新版本',
  refreshRevisions: '刷新版本列表',
  protectedPath: (path) => `${path} 是必需文件，不能删除、重命名或移动`,
  fileIssues: (count) => `${count} 个问题`,
  saveBlocked: (count) => `还有 ${count} 个错误，修复后才能保存`,
  workspaceChangedDuringSave: '校验期间内容有变化，请重新保存',
};

const enUS: WorkspaceEditorMessages = {
  workspaceTitle: 'Workspace',
  upToDate: 'Up to date',
  changed: (count) => `${count} changed`,
  validateWorkspace: 'Validate workspace',
  togglePreview: 'Toggle preview',
  changes: 'Changes',
  downloadZip: 'Download ZIP',
  importZip: 'Import ZIP',
  enterFullscreen: 'Enter fullscreen',
  exitFullscreen: 'Exit fullscreen',
  save: 'Save',
  saving: 'Saving...',
  formatDocument: 'Format document',
  formatting: 'Formatting...',
  files: 'Files',
  expandExplorer: 'Expand explorer',
  collapseExplorer: 'Collapse explorer',
  resizeExplorer: 'Resize explorer',
  newFile: 'New file',
  newFolder: 'New folder',
  noFiles: 'No files',
  binaryFile: 'Binary file',
  bytes: (count) => `${count.toLocaleString()} bytes`,
  preview: 'Preview',
  loadingWorkspace: 'Loading workspace',
  savingWorkspace: 'Saving workspace',
  unsavedChanges: 'Unsaved changes',
  saved: 'Saved',
  noFileSelected: 'No file selected',
  entries: (count) => `${count} entries`,
  problems: (count) => `${count} problems`,
  problemsTitle: 'Problems',
  createFile: 'Create file',
  createFolder: 'Create folder',
  fileName: 'File name',
  folderName: 'Folder name',
  create: 'Create',
  rename: 'Rename',
  newName: 'New name',
  cancel: 'Cancel',
  confirm: 'Confirm',
  delete: 'Delete',
  deleteConfirm: (name) => `Delete "${name}" and its contents?`,
  pathExists: (path) => `Path already exists: ${path}`,
  invalidName: 'Names cannot contain path separators.',
  actionsFor: (name) => `Actions for ${name}`,
  changedStatus: 'Changed',
  containsChanges: 'Contains changes',
  scrollTabsLeft: 'Scroll tabs left',
  scrollTabsRight: 'Scroll tabs right',
  openFiles: 'Open files',
  closeFile: (path) => `Close ${path}`,
  selectTextFile: 'Select a text file to edit',
  noChanges: 'No changes',
  changedFiles: (count) => `${count} changed files`,
  openFile: 'Open file',
  binaryChanged: 'Binary file changed',
  checking: 'Checking...',
  issueCount: (count) => `${count} issue${count === 1 ? '' : 's'}`,
  noProblems: 'No problems found',
  closeProblems: 'Close problems',
  validationResults: 'Validation results',
  previewUnavailable: 'Preview unavailable',
  workspacePreview: 'Workspace preview',
  previewFile: (path) => `Preview ${path}`,
  binarySize: (count) => `${count.toLocaleString()} byte binary file`,
  selectPreviewFile: 'Select a file to preview',
  revision: 'Revision',
  latest: 'Latest',
  refreshRevisions: 'Refresh revisions',
  protectedPath: (path) => `${path} is required and cannot be deleted, renamed, or moved`,
  fileIssues: (count) => `${count} issue${count === 1 ? '' : 's'}`,
  saveBlocked: (count) => `Fix ${count} error${count === 1 ? '' : 's'} before saving`,
  workspaceChangedDuringSave: 'The workspace changed during validation. Save again.',
};

const messageSets: Record<WorkspaceEditorLocale, WorkspaceEditorMessages> = {
  'zh-CN': zhCN,
  'en-US': enUS,
};

export const resolveWorkspaceEditorMessages = (
  locale: WorkspaceEditorLocale = 'zh-CN',
  overrides?: Partial<WorkspaceEditorMessages>
): WorkspaceEditorMessages => ({
  ...messageSets[locale],
  ...overrides,
});

export const WorkspaceEditorI18nContext = createContext<WorkspaceEditorMessages>(zhCN);

export const useWorkspaceEditorI18n = () => useContext(WorkspaceEditorI18nContext);
