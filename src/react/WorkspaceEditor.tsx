import type { ReactCodeMirrorRef } from '@uiw/react-codemirror';
import {
  AlignLeft,
  Braces,
  Download,
  Eye,
  FileDiff,
  FilePlus2,
  FolderPlus,
  LoaderCircle,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { CSSProperties, ReactNode, PointerEvent as ReactPointerEvent, Ref } from 'react';
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { zipWorkspaceCodec } from '../codecs';
import {
  getChangedPaths,
  getWorkspaceChanges,
  isProtectedWorkspacePath,
  normalizeWorkspacePath,
  removeWorkspacePath,
  renameWorkspacePath,
  type ValidationIssue,
  type WorkspaceChangeType,
  type WorkspaceCodec,
  type WorkspaceCommand,
  type WorkspaceFileActivity,
  type WorkspaceFormatter,
  type WorkspacePath,
  type WorkspaceSnapshot,
  type WorkspaceValidator,
} from '../core';
import { prettierWorkspaceFormatter } from '../formatters';
import { CodeEditor } from './CodeEditor';
import { DiffView } from './DiffView';
import { EditorTabs } from './EditorTabs';
import { FileTree } from './FileTree';
import {
  resolveWorkspaceEditorMessages,
  WorkspaceEditorI18nContext,
  type WorkspaceEditorLocale,
  type WorkspaceEditorMessages,
} from './i18n';
import { ValidationPanel } from './ValidationPanel';
import { WorkspaceDialog, type WorkspaceDialogState } from './WorkspaceDialog';
import { WorkspacePreview, type WorkspacePreviewRenderer } from './WorkspacePreview';

export interface WorkspaceEditorProps {
  value: WorkspaceSnapshot;
  baseline?: WorkspaceSnapshot;
  activePath?: WorkspacePath | null;
  defaultActivePath?: WorkspacePath | null;
  readOnly?: boolean;
  theme?: WorkspaceEditorTheme;
  loading?: boolean;
  className?: string;
  height?: number | string;
  title?: string;
  locale?: WorkspaceEditorLocale;
  messages?: Partial<WorkspaceEditorMessages>;
  fileName?: string;
  codec?: WorkspaceCodec<Blob | ArrayBuffer | Uint8Array, Blob>;
  commands?: WorkspaceCommand[];
  validators?: WorkspaceValidator[];
  /** Run validators on every change and show issues in the tree and editor. */
  validateOnChange?: boolean;
  /** Paths that cannot be deleted, renamed or moved, including the folders that contain them. */
  protectedPaths?: WorkspacePath[];
  formatter?: WorkspaceFormatter | false;
  formatOnOpen?: boolean;
  formatOnSave?: boolean;
  fileActivities?: Partial<Record<WorkspacePath, WorkspaceFileActivity>>;
  previewRenderer?: WorkspacePreviewRenderer;
  defaultShowPreview?: boolean;
  stateStorageKey?: string;
  onChange?(snapshot: WorkspaceSnapshot): void;
  onSave?(snapshot: WorkspaceSnapshot): void | Promise<void>;
  onActivePathChange?(path: WorkspacePath | null): void;
  onError?(error: Error): void;
  /** Show the toolbar button that replaces the workspace with a ZIP archive. Default true. */
  allowArchiveImport?: boolean;
  /** Extra panel rendered to the right of the editor area, e.g. a snippet or capability picker. */
  aside?: ReactNode;
  /** Imperative access for hosts, e.g. inserting text at the cursor from `aside`. */
  handleRef?: Ref<WorkspaceEditorHandle>;
}

export interface WorkspaceEditorHandle {
  /**
   * Replace the selection in the active text file with `text` and focus the editor.
   * Returns false when no editable text file is open.
   */
  insertText(text: string): boolean;
  /** Open a file in the editor. */
  openPath(path: WorkspacePath): void;
}

export type WorkspaceEditorTheme = 'light' | 'dark';

interface PersistedUiState {
  explorerCollapsed?: boolean;
  explorerWidth?: number;
  showPreview?: boolean;
}

interface AutomaticFormattingRecord {
  sourceContent: string;
  formattedContent: string;
}

const parentPath = (path: string) => path.split('/').slice(0, -1).join('/');
const baseName = (path: string) => path.split('/').filter(Boolean).at(-1) ?? '';
const remapPath = (path: string, oldPath: string, nextPath: string) =>
  path === oldPath || path.startsWith(`${oldPath}/`) ? `${nextPath}${path.slice(oldPath.length)}` : path;

const EMPTY_PATHS: WorkspacePath[] = [];

const loadUiState = (key?: string): PersistedUiState => {
  if (!key || typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? '{}') as PersistedUiState;
  } catch {
    return {};
  }
};

export function WorkspaceEditor({
  value,
  baseline: baselineProp,
  activePath: controlledActivePath,
  defaultActivePath,
  readOnly = false,
  theme = 'light',
  loading = false,
  className,
  height = 640,
  title,
  locale = 'zh-CN',
  messages,
  fileName = 'workspace.zip',
  codec = zipWorkspaceCodec,
  commands = [],
  validators = [],
  validateOnChange = false,
  protectedPaths = EMPTY_PATHS,
  formatter = prettierWorkspaceFormatter,
  formatOnOpen = true,
  formatOnSave = false,
  fileActivities = {},
  previewRenderer,
  defaultShowPreview = false,
  stateStorageKey,
  onChange,
  onSave,
  onActivePathChange,
  onError,
  allowArchiveImport = true,
  aside,
  handleRef,
}: WorkspaceEditorProps) {
  const text = useMemo(() => resolveWorkspaceEditorMessages(locale, messages), [locale, messages]);
  const resolvedTitle = title ?? text.workspaceTitle;
  const initialBaselineRef = useRef(value);
  const baseline = baselineProp ?? initialBaselineRef.current;
  const initialUiState = useRef(loadUiState(stateStorageKey)).current;
  const initialExplorerCollapsed =
    initialUiState.explorerCollapsed ??
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 720px)').matches);
  const textPaths = useMemo(
    () =>
      (Object.entries(value.files) as [WorkspacePath, (typeof value.files)[WorkspacePath]][])
        .filter(([, file]) => file.kind !== 'folder')
        .map(([path]) => path)
        .sort(),
    [value.files]
  );
  const automaticFormattingRef = useRef(new Map<WorkspacePath, AutomaticFormattingRecord>());
  const isAutomaticFormattingOnlyChange = useCallback(
    (path: WorkspacePath, current: WorkspaceSnapshot, base: WorkspaceSnapshot) => {
      const record = automaticFormattingRef.current.get(path);
      const currentFile = current.files[path];
      const baselineFile = base.files[path];
      return (
        record !== undefined &&
        currentFile?.kind === 'text' &&
        baselineFile?.kind === 'text' &&
        baselineFile.content === record.sourceContent &&
        currentFile.content === record.formattedContent
      );
    },
    []
  );
  const changes = useMemo(
    () =>
      getWorkspaceChanges(value, baseline).filter(
        (change) => !isAutomaticFormattingOnlyChange(change.path, value, baseline)
      ),
    [baseline, isAutomaticFormattingOnlyChange, value]
  );
  const changedPaths = useMemo(
    () => getChangedPaths(value, baseline).filter((path) => !isAutomaticFormattingOnlyChange(path, value, baseline)),
    [baseline, isAutomaticFormattingOnlyChange, value]
  );
  const changedPathSet = useMemo(() => new Set(changedPaths), [changedPaths]);
  const changeTypes = useMemo<Partial<Record<WorkspacePath, WorkspaceChangeType>>>(
    () => Object.fromEntries(changes.map((change) => [change.path, change.type])),
    [changes]
  );
  const [internalActivePath, setInternalActivePath] = useState<WorkspacePath | null>(
    defaultActivePath ?? textPaths[0] ?? null
  );
  const [openPaths, setOpenPaths] = useState<WorkspacePath[]>(() => (internalActivePath ? [internalActivePath] : []));
  const [view, setView] = useState<'editor' | 'diff'>('editor');
  const [dialog, setDialog] = useState<WorkspaceDialogState | null>(null);
  const [saving, setSaving] = useState(false);
  const [formatting, setFormatting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [explorerCollapsed, setExplorerCollapsed] = useState(initialExplorerCollapsed);
  const [explorerWidth, setExplorerWidth] = useState(initialUiState.explorerWidth ?? 250);
  const [explorerResizing, setExplorerResizing] = useState(false);
  const [showPreview, setShowPreview] = useState(initialUiState.showPreview ?? defaultShowPreview);
  const [fullscreen, setFullscreen] = useState(false);
  const [validationOpen, setValidationOpen] = useState(false);
  const [validationRunning, setValidationRunning] = useState(false);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const validationSequenceRef = useRef(0);
  const pendingFormatCountRef = useRef(0);
  const autoFormattedPathsRef = useRef(new Set<WorkspacePath>());
  const latestValueRef = useRef(value);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const codeMirrorRef = useRef<ReactCodeMirrorRef>(null);
  latestValueRef.current = value;
  const activePath = controlledActivePath === undefined ? internalActivePath : controlledActivePath;
  const activeFile = activePath ? value.files[activePath] : undefined;
  const activeFormatter = formatter === false ? undefined : formatter;
  const canFormat =
    activeFormatter !== undefined &&
    activePath !== null &&
    activeFile?.kind === 'text' &&
    activeFormatter.supports(activePath, activeFile);
  const mergedActivities = useMemo(() => {
    if (!saving) return fileActivities;
    const next = { ...fileActivities };
    for (const path of changedPaths) next[path] = { state: 'saving' };
    return next;
  }, [changedPaths, fileActivities, saving]);
  const editorStyle = {
    height: fullscreen ? '100vh' : height,
    '--workspace-editor-explorer-width': `${explorerWidth}px`,
  } as CSSProperties;

  useEffect(() => {
    setOpenPaths((paths) => {
      const nextPaths = paths.filter((path) => value.files[path]?.kind !== 'folder');
      if (activePath && value.files[activePath]?.kind !== 'folder' && !nextPaths.includes(activePath)) {
        nextPaths.push(activePath);
      }
      return nextPaths.length === paths.length && nextPaths.every((path, index) => path === paths[index])
        ? paths
        : nextPaths;
    });
    if (controlledActivePath === undefined && !activePath && textPaths.length > 0) {
      const nextPath =
        defaultActivePath && value.files[defaultActivePath]?.kind !== 'folder'
          ? defaultActivePath
          : (textPaths[0] ?? null);
      setInternalActivePath(nextPath);
      setOpenPaths(nextPath ? [nextPath] : []);
      onActivePathChange?.(nextPath);
      return;
    }
    if (activePath && !value.files[activePath]) {
      const nextPath = textPaths[0] ?? null;
      if (controlledActivePath === undefined) setInternalActivePath(nextPath);
      onActivePathChange?.(nextPath);
    }
  }, [activePath, controlledActivePath, defaultActivePath, onActivePathChange, textPaths, value.files]);

  useEffect(() => {
    if (!stateStorageKey) return;
    window.localStorage.setItem(
      stateStorageKey,
      JSON.stringify({ explorerCollapsed, explorerWidth, showPreview } satisfies PersistedUiState)
    );
  }, [explorerCollapsed, explorerWidth, showPreview, stateStorageKey]);

  useEffect(() => {
    if (
      !formatOnOpen ||
      readOnly ||
      !onChange ||
      !activeFormatter ||
      !activePath ||
      activeFile?.kind !== 'text' ||
      !activeFormatter.supports(activePath, activeFile) ||
      autoFormattedPathsRef.current.has(activePath)
    ) {
      return;
    }

    const path = activePath;
    const sourceFile = activeFile;
    autoFormattedPathsRef.current.add(path);
    pendingFormatCountRef.current += 1;
    setFormatting(true);

    void Promise.resolve(activeFormatter.format(path, sourceFile))
      .then((content) => {
        const current = latestValueRef.current;
        const currentFile = current.files[path];
        if (
          currentFile?.kind !== 'text' ||
          currentFile.content !== sourceFile.content ||
          content === currentFile.content
        ) {
          return;
        }
        const next = {
          ...current,
          files: {
            ...current.files,
            [path]: { ...currentFile, content },
          },
        };
        automaticFormattingRef.current.set(path, {
          sourceContent: sourceFile.content,
          formattedContent: content,
        });
        latestValueRef.current = next;
        onChange(next);
      })
      .catch((error: unknown) => {
        const resolved = error instanceof Error ? error : new Error(String(error));
        setSaveError(resolved.message);
        onError?.(resolved);
      })
      .finally(() => {
        pendingFormatCountRef.current -= 1;
        if (pendingFormatCountRef.current === 0) setFormatting(false);
      });
  }, [activeFile, activeFormatter, activePath, formatOnOpen, onChange, onError, readOnly]);

  useEffect(() => {
    if (!validateOnChange || validators.length === 0) return;
    const sequence = ++validationSequenceRef.current;
    const snapshot = value;
    void Promise.all(validators.map((validator) => validator.validate(snapshot)))
      .then((results) => {
        if (sequence === validationSequenceRef.current && latestValueRef.current === snapshot)
          setIssues(results.flat());
      })
      .catch((error: unknown) => {
        if (sequence !== validationSequenceRef.current) return;
        const resolved = error instanceof Error ? error : new Error(String(error));
        setSaveError(resolved.message);
        onError?.(resolved);
      });
  }, [onError, validateOnChange, validators, value]);

  const issuesByPath = useMemo(() => {
    const grouped: Partial<Record<WorkspacePath, ValidationIssue[]>> = {};
    for (const issue of issues) {
      if (!issue.path) continue;
      const list = grouped[issue.path] ?? [];
      list.push(issue);
      grouped[issue.path] = list;
    }
    return grouped;
  }, [issues]);
  const errorCount = issues.filter((issue) => issue.severity === 'error').length;
  const activeIssues = activePath ? (issuesByPath[activePath] ?? []) : [];

  const reportError = (error: unknown) => {
    const resolved = error instanceof Error ? error : new Error(String(error));
    setSaveError(resolved.message);
    onError?.(resolved);
  };

  const setActivePath = (path: WorkspacePath | null) => {
    if (controlledActivePath === undefined) setInternalActivePath(path);
    onActivePathChange?.(path);
  };

  const selectPath = (path: WorkspacePath) => {
    if (value.files[path]?.kind === 'folder') return;
    setView('editor');
    setOpenPaths((paths) => (paths.includes(path) ? paths : [...paths, path]));
    setActivePath(path);
  };

  const closePath = (path: WorkspacePath) => {
    setOpenPaths((paths) => {
      const index = paths.indexOf(path);
      const nextPaths = paths.filter((item) => item !== path);
      if (activePath === path) setActivePath(nextPaths[Math.max(0, index - 1)] ?? null);
      return nextPaths;
    });
  };

  const updateSnapshot = (files: WorkspaceSnapshot['files']) => {
    const trackedPaths = new Set([...automaticFormattingRef.current.keys(), ...autoFormattedPathsRef.current]);
    for (const path of trackedPaths) {
      const previousFile = value.files[path];
      const nextFile = files[path];
      if (previousFile?.kind !== nextFile?.kind || previousFile === undefined || nextFile === undefined) {
        automaticFormattingRef.current.delete(path);
        autoFormattedPathsRef.current.delete(path);
      } else if (
        previousFile.kind === 'text' &&
        nextFile.kind === 'text' &&
        previousFile.content !== nextFile.content
      ) {
        automaticFormattingRef.current.delete(path);
      }
    }
    const next = { ...value, files };
    latestValueRef.current = next;
    onChange?.(next);
  };

  const updateActiveFile = (content: string) => {
    if (!activePath || activeFile?.kind !== 'text' || readOnly) return;
    updateSnapshot({ ...value.files, [activePath]: { ...activeFile, content } });
  };

  useImperativeHandle(handleRef, () => ({
    insertText(snippet) {
      const view = codeMirrorRef.current?.view;
      if (!view || readOnly || view.state.readOnly) return false;
      const { from, to } = view.state.selection.main;
      view.dispatch({
        changes: { from, to, insert: snippet },
        selection: { anchor: from + snippet.length },
        scrollIntoView: true,
        userEvent: 'input.paste',
      });
      view.focus();
      return true;
    },
    openPath(path) {
      selectPath(path);
    },
  }));

  const validate = async (): Promise<ValidationIssue[]> => {
    const results = await Promise.all(validators.map((validator) => validator.validate(value)));
    return results.flat();
  };

  const runValidation = async () => {
    const sequence = ++validationSequenceRef.current;
    const validationSnapshot = value;
    try {
      setValidationOpen(true);
      setValidationRunning(true);
      const nextIssues = (
        await Promise.all(validators.map((validator) => validator.validate(validationSnapshot)))
      ).flat();
      if (sequence === validationSequenceRef.current && latestValueRef.current === validationSnapshot) {
        setIssues(nextIssues);
      }
    } catch (error) {
      if (sequence === validationSequenceRef.current) reportError(error);
    } finally {
      if (sequence === validationSequenceRef.current) setValidationRunning(false);
    }
  };

  const commandContext = { snapshot: value, baseline, activePath, changedPaths, validate };

  const runCommand = async (command: WorkspaceCommand) => {
    try {
      await command.run(commandContext);
    } catch (error) {
      reportError(error);
    }
  };

  const formatActiveFile = async (): Promise<WorkspaceSnapshot> => {
    const path = activePath;
    const source = path ? latestValueRef.current.files[path] : undefined;
    if (!activeFormatter || !path || source?.kind !== 'text' || !activeFormatter.supports(path, source)) {
      return latestValueRef.current;
    }
    pendingFormatCountRef.current += 1;
    setFormatting(true);
    try {
      const content = await activeFormatter.format(path, source);
      const current = latestValueRef.current;
      const currentFile = current.files[path];
      if (currentFile?.kind !== 'text' || currentFile.content !== source.content || content === currentFile.content) {
        return current;
      }
      const next = {
        ...current,
        files: {
          ...current.files,
          [path]: { ...currentFile, content },
        },
      };
      latestValueRef.current = next;
      onChange?.(next);
      return next;
    } finally {
      pendingFormatCountRef.current -= 1;
      if (pendingFormatCountRef.current === 0) setFormatting(false);
    }
  };

  const formatDocument = async () => {
    try {
      await formatActiveFile();
    } catch (error) {
      reportError(error);
    }
  };

  const save = async () => {
    if (!onSave || readOnly || saving || formatting) return;
    try {
      setSaveError(null);
      setSaving(true);
      const snapshot = formatOnSave ? await formatActiveFile() : value;
      const sequence = ++validationSequenceRef.current;
      const results = (await Promise.all(validators.map((validator) => validator.validate(snapshot)))).flat();
      if (sequence === validationSequenceRef.current) setIssues(results);
      const blocking = results.filter((issue) => issue.severity === 'error').length;
      if (blocking > 0) {
        setValidationOpen(true);
        setSaveError(text.saveBlocked(blocking));
        return;
      }
      if (latestValueRef.current !== snapshot) {
        throw new Error(text.workspaceChangedDuringSave);
      }
      await onSave(snapshot);
    } catch (error) {
      reportError(error);
    } finally {
      setSaving(false);
    }
  };

  const createEntry = (parent: string, type: 'file' | 'folder') => {
    setDialog({
      title: type === 'file' ? text.createFile : text.createFolder,
      label: type === 'file' ? text.fileName : text.folderName,
      confirmLabel: text.create,
      onConfirm(name) {
        try {
          const path = normalizeWorkspacePath(`${parent}/${name}`);
          if (value.files[path]) throw new Error(text.pathExists(path));
          updateSnapshot({
            ...value.files,
            [path]: type === 'file' ? { kind: 'text', content: '' } : { kind: 'folder' },
          });
          if (type === 'file') selectPath(path);
        } catch (error) {
          reportError(error);
        }
      },
    });
  };

  const guardProtected = (path: string) => {
    if (!isProtectedWorkspacePath(path, protectedPaths)) return false;
    reportError(new Error(text.protectedPath(path)));
    return true;
  };

  const relocateEntry = (path: string, nextPath: string) => {
    if (guardProtected(path)) return;
    try {
      const normalizedNextPath = normalizeWorkspacePath(nextPath);
      if (normalizedNextPath === path) return;
      updateSnapshot(renameWorkspacePath(value.files, path, normalizedNextPath));
      setOpenPaths((paths) => paths.map((item) => remapPath(item, path, normalizedNextPath) as WorkspacePath));
      if (activePath === path || activePath?.startsWith(`${path}/`)) {
        setActivePath(remapPath(activePath, path, normalizedNextPath) as WorkspacePath);
      }
    } catch (error) {
      reportError(error);
    }
  };

  const renameEntry = (path: string, name: string) => {
    if (name.includes('/') || name.includes('\\')) {
      reportError(new Error(text.invalidName));
      return;
    }
    relocateEntry(path, `${parentPath(path)}/${name}`);
  };

  const moveEntry = (path: string, targetParentPath: string) => {
    if (path === targetParentPath || targetParentPath.startsWith(`${path}/`)) return;
    relocateEntry(path, `${targetParentPath}/${baseName(path)}`);
  };

  const removeEntry = (path: string) => {
    if (guardProtected(path)) return;
    if (!window.confirm(text.deleteConfirm(baseName(path)))) return;
    updateSnapshot(removeWorkspacePath(value.files, path));
    setOpenPaths((paths) => paths.filter((item) => item !== path && !item.startsWith(`${path}/`)));
  };

  const importArchive = async (file: File) => {
    try {
      const snapshot = await codec.decode(file);
      automaticFormattingRef.current.clear();
      autoFormattedPathsRef.current.clear();
      latestValueRef.current = snapshot;
      onChange?.(snapshot);
      const firstPath = (Object.keys(snapshot.files) as WorkspacePath[]).find(
        (path) => snapshot.files[path]?.kind !== 'folder'
      );
      setOpenPaths(firstPath ? [firstPath] : []);
      setActivePath(firstPath ?? null);
    } catch (error) {
      reportError(error);
    }
  };

  const exportArchive = async () => {
    try {
      const blob = await codec.encode(value);
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = fileName;
      anchor.click();
      URL.revokeObjectURL(href);
    } catch (error) {
      reportError(error);
    }
  };

  const beginExplorerResize = (event: ReactPointerEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = explorerWidth;
    const handle = event.currentTarget as HTMLElement;
    let frame = 0;
    let latestWidth = startWidth;
    setExplorerResizing(true);
    handle.setPointerCapture?.(event.pointerId);

    const move = (moveEvent: PointerEvent) => {
      latestWidth = Math.min(480, Math.max(170, startWidth + moveEvent.clientX - startX));
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setExplorerWidth(latestWidth);
      });
    };

    const stop = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      setExplorerWidth(latestWidth);
      setExplorerResizing(false);
      handle.releasePointerCapture?.(event.pointerId);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  };

  return (
    <WorkspaceEditorI18nContext.Provider value={text}>
      <div
        className={[
          'workspace-editor',
          `is-theme-${theme}`,
          fullscreen ? 'is-fullscreen' : '',
          explorerCollapsed ? 'is-explorer-collapsed' : '',
          explorerResizing ? 'is-explorer-resizing' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        style={editorStyle}
        role="application"
        aria-label={resolvedTitle}
        data-read-only={readOnly ? 'true' : 'false'}
        data-theme={theme}
        onKeyDown={(event) => {
          if (event.shiftKey && event.altKey && event.key.toLowerCase() === 'f' && canFormat) {
            event.preventDefault();
            void formatDocument();
            return;
          }
          if (!(event.metaKey || event.ctrlKey)) return;
          if (event.key.toLowerCase() === 's' && onSave && !readOnly) {
            event.preventDefault();
            void save();
          } else if (event.key.toLowerCase() === 'b') {
            event.preventDefault();
            setExplorerCollapsed((current) => !current);
          } else if (event.shiftKey && event.key.toLowerCase() === 'd') {
            event.preventDefault();
            setView((current) => (current === 'diff' ? 'editor' : 'diff'));
          }
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".zip,application/zip"
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void importArchive(file);
          }}
        />
        <header className="workspace-editor__toolbar">
          <div className="workspace-editor__identity">
            <strong>{resolvedTitle}</strong>
            <span>{changedPaths.length ? text.changed(changedPaths.length) : text.upToDate}</span>
          </div>
          <div className="workspace-editor__commands">
            {commands.map((command) => (
              <button
                key={command.id}
                type="button"
                className="workspace-editor__text-button"
                disabled={command.disabled?.(commandContext)}
                onClick={() => void runCommand(command)}
              >
                {command.label}
              </button>
            ))}
            {validators.length > 0 && (
              <button
                type="button"
                className={`workspace-editor__icon-button${validationOpen ? ' is-active' : ''}`}
                data-tooltip={text.validateWorkspace}
                aria-label={text.validateWorkspace}
                disabled={validationRunning}
                onClick={() => void runValidation()}
              >
                <ShieldCheck size={16} />
              </button>
            )}
            {!readOnly && canFormat && (
              <button
                type="button"
                className="workspace-editor__icon-button"
                data-tooltip={text.formatDocument}
                aria-label={text.formatDocument}
                disabled={formatting}
                onClick={() => void formatDocument()}
              >
                {formatting ? <LoaderCircle className="workspace-editor__spin" size={16} /> : <AlignLeft size={16} />}
              </button>
            )}
            <button
              type="button"
              className={`workspace-editor__icon-button${showPreview ? ' is-active' : ''}`}
              data-tooltip={text.togglePreview}
              aria-label={text.togglePreview}
              onClick={() => setShowPreview((current) => !current)}
            >
              <Eye size={16} />
            </button>
            <button
              type="button"
              className={`workspace-editor__icon-button${view === 'diff' ? ' is-active' : ''}`}
              data-tooltip={text.changes}
              aria-label={text.changes}
              onClick={() => setView((current) => (current === 'diff' ? 'editor' : 'diff'))}
            >
              <FileDiff size={16} />
            </button>
            <button
              type="button"
              className="workspace-editor__icon-button"
              data-tooltip={text.downloadZip}
              aria-label={text.downloadZip}
              onClick={() => void exportArchive()}
            >
              <Download size={16} />
            </button>
            {!readOnly && allowArchiveImport && (
              <button
                type="button"
                className="workspace-editor__icon-button"
                data-tooltip={text.importZip}
                aria-label={text.importZip}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={16} />
              </button>
            )}
            <button
              type="button"
              className="workspace-editor__icon-button"
              data-tooltip={fullscreen ? text.exitFullscreen : text.enterFullscreen}
              data-tooltip-placement="end"
              aria-label={fullscreen ? text.exitFullscreen : text.enterFullscreen}
              onClick={() => setFullscreen((current) => !current)}
            >
              {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            {!readOnly && onSave && (
              <button
                type="button"
                className="workspace-editor__save-button"
                disabled={saving || formatting || changedPaths.length === 0 || (validateOnChange && errorCount > 0)}
                onClick={() => void save()}
              >
                <Save size={15} />
                <span>{saving ? text.saving : text.save}</span>
              </button>
            )}
          </div>
        </header>
        <div className="workspace-editor__body">
          <aside className="workspace-editor__explorer" aria-label={text.files}>
            <div className="workspace-editor__panel-heading">
              <span className="workspace-editor__panel-title">{text.files}</span>
              <div className="workspace-editor__panel-controls">
                <button
                  type="button"
                  className="workspace-editor__icon-button"
                  title={explorerCollapsed ? text.expandExplorer : text.collapseExplorer}
                  aria-label={explorerCollapsed ? text.expandExplorer : text.collapseExplorer}
                  onClick={() => setExplorerCollapsed((current) => !current)}
                >
                  {explorerCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
                </button>
                {!readOnly && (
                  <>
                    <button
                      type="button"
                      className="workspace-editor__icon-button workspace-editor__panel-action"
                      title={text.newFile}
                      aria-label={text.newFile}
                      onClick={() => createEntry('', 'file')}
                    >
                      <FilePlus2 size={15} />
                    </button>
                    <button
                      type="button"
                      className="workspace-editor__icon-button workspace-editor__panel-action"
                      title={text.newFolder}
                      aria-label={text.newFolder}
                      onClick={() => createEntry('', 'folder')}
                    >
                      <FolderPlus size={15} />
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="workspace-editor__explorer-content" aria-hidden={explorerCollapsed}>
              {Object.keys(value.files).length ? (
                <FileTree
                  files={value.files}
                  activePath={activePath}
                  theme={theme}
                  changeTypes={changeTypes}
                  activities={mergedActivities}
                  readOnly={readOnly}
                  issues={issuesByPath}
                  protectedPaths={protectedPaths}
                  onOpen={selectPath}
                  onCreate={createEntry}
                  onRename={renameEntry}
                  onRemove={removeEntry}
                  onMove={moveEntry}
                />
              ) : (
                <div className="workspace-editor__empty is-compact">{text.noFiles}</div>
              )}
            </div>
          </aside>
          <hr
            className="workspace-editor__resize-handle"
            aria-label={text.resizeExplorer}
            aria-hidden={explorerCollapsed}
            aria-orientation="vertical"
            onPointerDown={explorerCollapsed ? undefined : beginExplorerResize}
          />
          <main className="workspace-editor__main">
            {loading ? (
              <div className="workspace-editor__skeleton" role="status" aria-label={text.loadingWorkspace}>
                <span />
                <span />
                <span />
                <span />
              </div>
            ) : view === 'diff' ? (
              <DiffView
                snapshot={value}
                baseline={baseline}
                changes={changes}
                onOpen={(path) => {
                  selectPath(path);
                  setView('editor');
                }}
              />
            ) : (
              <>
                <EditorTabs
                  paths={openPaths}
                  activePath={activePath}
                  changedPaths={changedPathSet}
                  activities={mergedActivities}
                  onSelect={selectPath}
                  onClose={closePath}
                />
                <div className={`workspace-editor__stage${showPreview ? ' has-preview' : ''}`}>
                  <div className="workspace-editor__editor">
                    {activeIssues.length > 0 && (
                      <ul className="workspace-editor__file-issues" aria-label={text.fileIssues(activeIssues.length)}>
                        {activeIssues.map((issue) => (
                          <li key={`${issue.code ?? ''}-${issue.message}`} className={`is-${issue.severity}`}>
                            {issue.message}
                          </li>
                        ))}
                      </ul>
                    )}
                    {activeFile?.kind === 'binary' ? (
                      <div className="workspace-editor__empty">
                        <strong>{text.binaryFile}</strong>
                        <span>{text.bytes(activeFile.content.byteLength)}</span>
                      </div>
                    ) : (
                      <CodeEditor
                        ref={codeMirrorRef}
                        path={activePath}
                        file={activeFile?.kind === 'text' ? activeFile : undefined}
                        readOnly={readOnly}
                        theme={theme}
                        onChange={updateActiveFile}
                        {...(onSave ? { onSave: () => void save() } : {})}
                      />
                    )}
                  </div>
                  {showPreview && (
                    <section className="workspace-editor__preview">
                      <header>{text.preview}</header>
                      <div>
                        <WorkspacePreview
                          snapshot={value}
                          activePath={activePath}
                          file={activeFile}
                          onOpenPath={selectPath}
                          {...(previewRenderer ? { renderer: previewRenderer } : {})}
                        />
                      </div>
                    </section>
                  )}
                </div>
              </>
            )}
            {validationOpen && (
              <ValidationPanel
                issues={issues}
                running={validationRunning}
                onClose={() => setValidationOpen(false)}
                onOpen={selectPath}
              />
            )}
          </main>
          {aside ? <aside className="workspace-editor__aside">{aside}</aside> : null}
        </div>
        <footer className="workspace-editor__statusbar">
          <span className={saveError ? 'is-error' : ''}>
            {saveError
              ? saveError
              : saving
                ? text.savingWorkspace
                : changedPaths.length
                  ? text.unsavedChanges
                  : text.saved}
          </span>
          <span>{activePath ?? text.noFileSelected}</span>
          <span>
            <Braces size={13} /> {text.entries(Object.keys(value.files).length)}
          </span>
          {validators.length > 0 && (
            <button type="button" disabled={validationRunning} onClick={() => void runValidation()}>
              {text.problems(issues.length)}
            </button>
          )}
        </footer>
        <WorkspaceDialog state={dialog} onClose={() => setDialog(null)} />
      </div>
    </WorkspaceEditorI18nContext.Provider>
  );
}
