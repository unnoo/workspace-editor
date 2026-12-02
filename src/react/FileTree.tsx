import {
  ChevronDown,
  ChevronRight,
  CircleAlert,
  File,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildWorkspaceTree,
  isProtectedWorkspacePath,
  type ValidationIssue,
  type WorkspaceChangeType,
  type WorkspaceFileActivity,
  type WorkspaceFiles,
  type WorkspacePath,
  type WorkspaceTreeNode,
} from '../core';
import { useWorkspaceEditorI18n } from './i18n';

interface FileTreeProps {
  files: WorkspaceFiles;
  activePath: WorkspacePath | null;
  theme: 'light' | 'dark';
  changeTypes: Partial<Record<WorkspacePath, WorkspaceChangeType>>;
  activities?: Partial<Record<WorkspacePath, WorkspaceFileActivity>>;
  readOnly: boolean;
  issues?: Partial<Record<WorkspacePath, ValidationIssue[]>>;
  protectedPaths?: readonly WorkspacePath[];
  onOpen(path: WorkspacePath): void;
  onCreate(parentPath: string, type: 'file' | 'folder'): void;
  onRename(path: string, name: string): void;
  onRemove(path: string): void;
  onMove(path: string, parentPath: string): void;
}

interface TreeNodeProps extends Omit<FileTreeProps, 'files'> {
  node: WorkspaceTreeNode;
  depth: number;
  renamingPath: string | null;
  setRenamingPath(path: string | null): void;
}

const parentPath = (path: string) => path.split('/').slice(0, -1).join('/');

function InlineName({
  initialValue,
  onCancel,
  onCommit,
}: {
  initialValue: string;
  onCancel(): void;
  onCommit(name: string): void;
}) {
  const text = useWorkspaceEditorI18n();
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const commit = () => {
    const name = value.trim();
    if (!name || name === initialValue) onCancel();
    else onCommit(name);
  };

  return (
    <input
      ref={inputRef}
      className="workspace-editor__tree-rename"
      value={value}
      aria-label={`${text.rename} ${initialValue}`}
      spellCheck={false}
      onChange={(event) => setValue(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') commit();
        if (event.key === 'Escape') onCancel();
      }}
    />
  );
}

function TreeNode({
  node,
  depth,
  activePath,
  changeTypes,
  activities = {},
  readOnly,
  issues = {},
  protectedPaths = [],
  theme,
  renamingPath,
  setRenamingPath,
  onOpen,
  onCreate,
  onRename,
  onRemove,
  onMove,
}: TreeNodeProps) {
  const text = useWorkspaceEditorI18n();
  const [expanded, setExpanded] = useState(true);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [dropTarget, setDropTarget] = useState(false);
  const isFolder = node.type === 'folder';
  const activity = activities[node.path as WorkspacePath];
  const directChange = changeTypes[node.path as WorkspacePath];
  const descendantChange = Object.keys(changeTypes).some((path) => path.startsWith(`${node.path}/`));
  const ownIssues = issues[node.path as WorkspacePath] ?? [];
  const descendantIssues = isFolder
    ? Object.entries(issues).flatMap(([path, list]) => (path.startsWith(`${node.path}/`) ? (list ?? []) : []))
    : [];
  const visibleIssues = ownIssues.length ? ownIssues : descendantIssues;
  const issueSeverity = visibleIssues.some((issue) => issue.severity === 'error')
    ? 'error'
    : visibleIssues.length
      ? 'warning'
      : undefined;
  const locked = isProtectedWorkspacePath(node.path, protectedPaths);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('pointerdown', close);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('blur', close);
    };
  }, [menu]);

  const activate = () => {
    if (isFolder) setExpanded((value) => !value);
    else onOpen(node.path as WorkspacePath);
  };

  const openMenu = (x: number, y: number) => {
    if (readOnly) return;
    setMenu({
      x: Math.max(8, Math.min(x, window.innerWidth - 150)),
      y: Math.max(8, Math.min(y, window.innerHeight - (isFolder ? 142 : 82))),
    });
  };

  const menuContent =
    menu &&
    typeof document !== 'undefined' &&
    createPortal(
      <div
        className="workspace-editor__tree-menu is-context"
        data-theme={theme}
        style={{ left: menu.x, top: menu.y }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {isFolder && (
          <>
            <button
              type="button"
              onClick={() => {
                setMenu(null);
                onCreate(node.path, 'file');
              }}
            >
              <FilePlus2 size={14} /> {text.newFile}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenu(null);
                onCreate(node.path, 'folder');
              }}
            >
              <FolderPlus size={14} /> {text.newFolder}
            </button>
          </>
        )}
        {!locked && (
          <>
            <button
              type="button"
              onClick={() => {
                setMenu(null);
                setRenamingPath(node.path);
              }}
            >
              <Pencil size={14} /> {text.rename}
            </button>
            <button
              type="button"
              className="is-danger"
              onClick={() => {
                setMenu(null);
                onRemove(node.path);
              }}
            >
              <Trash2 size={14} /> {text.delete}
            </button>
          </>
        )}
      </div>,
      document.body
    );

  return (
    <li className="workspace-editor__tree-node">
      <div
        role="treeitem"
        tabIndex={-1}
        aria-expanded={isFolder ? expanded : undefined}
        className={[
          'workspace-editor__tree-row',
          node.path === activePath ? 'is-active' : '',
          directChange || descendantChange ? 'is-changed' : '',
          dropTarget ? 'is-drop-target' : '',
          issueSeverity ? `has-${issueSeverity}` : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={{ paddingLeft: 8 + depth * 14 }}
        draggable={!readOnly && !locked && renamingPath !== node.path}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/workspace-path', node.path);
        }}
        onDragOver={(event) => {
          if (readOnly) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          setDropTarget(true);
        }}
        onDragLeave={() => setDropTarget(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDropTarget(false);
          const source = event.dataTransfer.getData('text/workspace-path');
          if (source) onMove(source, isFolder ? node.path : parentPath(node.path));
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          openMenu(event.clientX, event.clientY);
        }}
      >
        <button
          type="button"
          className="workspace-editor__tree-main"
          title={
            visibleIssues.length ? `${node.path}\n${visibleIssues.map((issue) => issue.message).join('\n')}` : node.path
          }
          onClick={activate}
        >
          <span className="workspace-editor__tree-chevron">
            {isFolder && (expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
          </span>
          {isFolder ? expanded ? <FolderOpen size={15} /> : <Folder size={15} /> : <File size={15} />}
          {renamingPath === node.path ? (
            <InlineName
              initialValue={node.name}
              onCancel={() => setRenamingPath(null)}
              onCommit={(name) => {
                setRenamingPath(null);
                onRename(node.path, name);
              }}
            />
          ) : (
            <span className="workspace-editor__tree-name">{node.name}</span>
          )}
          {issueSeverity && (
            <span className={`workspace-editor__issue-badge is-${issueSeverity}`}>
              {visibleIssues.length}
              <span className="workspace-editor__sr-only">{text.fileIssues(visibleIssues.length)}</span>
            </span>
          )}
          {activity?.state === 'loading' || activity?.state === 'saving' ? (
            <LoaderCircle className="workspace-editor__spin" size={13} />
          ) : activity?.state === 'error' ? (
            <CircleAlert className="workspace-editor__activity-error" size={13} />
          ) : directChange ? (
            <span className={`workspace-editor__change-label is-${directChange}`}>
              {directChange === 'added' ? 'A' : directChange === 'deleted' ? 'D' : 'M'}
            </span>
          ) : descendantChange ? (
            <span className="workspace-editor__change-dot" title={text.containsChanges} />
          ) : null}
        </button>
        {!readOnly && (isFolder || !locked) && (
          <button
            type="button"
            className="workspace-editor__icon-button workspace-editor__tree-menu-trigger"
            title={text.actionsFor(node.name)}
            aria-label={text.actionsFor(node.name)}
            onClick={(event) => {
              event.stopPropagation();
              const rect = event.currentTarget.getBoundingClientRect();
              openMenu(rect.right - 142, rect.bottom);
            }}
          >
            <MoreHorizontal size={15} />
          </button>
        )}
        {menuContent}
      </div>
      {isFolder && (
        <div
          className={`workspace-editor__tree-children${expanded ? ' is-expanded' : ''}`}
          aria-hidden={!expanded}
          inert={!expanded}
        >
          <ul>
            {node.children.map((child) => (
              <TreeNode
                key={child.path}
                node={child}
                depth={depth + 1}
                activePath={activePath}
                changeTypes={changeTypes}
                activities={activities}
                readOnly={readOnly}
                issues={issues}
                protectedPaths={protectedPaths}
                theme={theme}
                renamingPath={renamingPath}
                setRenamingPath={setRenamingPath}
                onOpen={onOpen}
                onCreate={onCreate}
                onRename={onRename}
                onRemove={onRemove}
                onMove={onMove}
              />
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

export function FileTree(props: FileTreeProps) {
  const text = useWorkspaceEditorI18n();
  const tree = useMemo(() => buildWorkspaceTree(props.files), [props.files]);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [rootDropTarget, setRootDropTarget] = useState(false);

  return (
    <ul
      aria-label={text.files}
      className={`workspace-editor__tree${rootDropTarget ? ' is-drop-target' : ''}`}
      onDragOver={(event) => {
        if (event.target !== event.currentTarget || props.readOnly) return;
        event.preventDefault();
        setRootDropTarget(true);
      }}
      onDragLeave={() => setRootDropTarget(false)}
      onDrop={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        setRootDropTarget(false);
        const source = event.dataTransfer.getData('text/workspace-path');
        if (source) props.onMove(source, '');
      }}
    >
      {tree.map((node) => (
        <TreeNode
          key={node.path}
          {...props}
          node={node}
          depth={0}
          renamingPath={renamingPath}
          setRenamingPath={setRenamingPath}
        />
      ))}
    </ul>
  );
}
