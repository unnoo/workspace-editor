import type { WorkspaceFile, WorkspaceFileChange, WorkspaceFiles, WorkspacePath, WorkspaceSnapshot } from './types';

export const normalizeWorkspacePath = (path: string): WorkspacePath => {
  const segments = path.replace(/\\/g, '/').split('/').filter(Boolean);
  if (segments.length === 0) {
    throw new Error('Workspace paths must point to a file.');
  }
  if (segments.some((segment) => segment === '.' || segment === '..')) {
    throw new Error('Workspace paths cannot contain "." or ".." segments.');
  }
  return `/${segments.join('/')}`;
};

export const createWorkspaceSnapshot = (
  files: WorkspaceFiles = {},
  options: Omit<WorkspaceSnapshot, 'files'> = {}
): WorkspaceSnapshot => ({
  ...options,
  files,
});

export const getChangedPaths = (current: WorkspaceSnapshot, baseline: WorkspaceSnapshot): WorkspacePath[] => {
  const paths = new Set<WorkspacePath>([
    ...(Object.keys(current.files) as WorkspacePath[]),
    ...(Object.keys(baseline.files) as WorkspacePath[]),
  ]);

  return [...paths]
    .filter((path) => {
      const currentFile = current.files[path];
      const baselineFile = baseline.files[path];
      if (!currentFile || !baselineFile || currentFile.kind !== baselineFile.kind) {
        return currentFile !== baselineFile;
      }
      if (currentFile.kind === 'text' && baselineFile.kind === 'text') {
        return currentFile.content !== baselineFile.content;
      }
      if (currentFile.kind === 'binary' && baselineFile.kind === 'binary') {
        if (currentFile.content.byteLength !== baselineFile.content.byteLength) return true;
        return currentFile.content.some((byte, index) => byte !== baselineFile.content[index]);
      }
      return false;
    })
    .sort();
};

const workspaceFilesEqual = (left?: WorkspaceFile, right?: WorkspaceFile): boolean => {
  if (!left || !right || left.kind !== right.kind) return left === right;
  if (left.kind === 'text' && right.kind === 'text') return left.content === right.content;
  if (left.kind === 'binary' && right.kind === 'binary') {
    return (
      left.content.byteLength === right.content.byteLength &&
      left.content.every((byte, index) => byte === right.content[index])
    );
  }
  return left.kind === 'folder' && right.kind === 'folder';
};

export const getWorkspaceChanges = (current: WorkspaceSnapshot, baseline: WorkspaceSnapshot): WorkspaceFileChange[] => {
  const paths = new Set<WorkspacePath>([
    ...(Object.keys(current.files) as WorkspacePath[]),
    ...(Object.keys(baseline.files) as WorkspacePath[]),
  ]);

  return [...paths].sort().flatMap((path): WorkspaceFileChange[] => {
    const before = baseline.files[path];
    const after = current.files[path];
    if (workspaceFilesEqual(before, after)) return [];
    if (!before && after) return [{ path, type: 'added', after }];
    if (before && !after) return [{ path, type: 'deleted', before }];
    if (before && after) return [{ path, type: 'modified', before, after }];
    return [];
  });
};

export interface WorkspaceTreeNode {
  path: string;
  name: string;
  type: 'file' | 'folder';
  children: WorkspaceTreeNode[];
}

export const buildWorkspaceTree = (files: WorkspaceFiles): WorkspaceTreeNode[] => {
  const roots: WorkspaceTreeNode[] = [];
  const nodes = new Map<string, WorkspaceTreeNode>();

  (Object.keys(files) as WorkspacePath[]).sort().forEach((path) => {
    const segments = path.split('/').filter(Boolean);
    let currentPath = '';

    segments.forEach((segment, index) => {
      const parentPath = currentPath;
      currentPath = `${currentPath}/${segment}`;
      const isExplicitFolder = files[path]?.kind === 'folder';
      const isFile = index === segments.length - 1 && !isExplicitFolder;
      if (nodes.has(currentPath)) return;

      const node: WorkspaceTreeNode = {
        path: currentPath,
        name: segment,
        type: isFile ? 'file' : 'folder',
        children: [],
      };
      nodes.set(currentPath, node);
      if (!parentPath) roots.push(node);
      else nodes.get(parentPath)?.children.push(node);
    });
  });

  const sortNodes = (items: WorkspaceTreeNode[]) => {
    items.sort((left, right) => {
      if (left.type !== right.type) return left.type === 'folder' ? -1 : 1;
      return left.name.localeCompare(right.name);
    });
    items.forEach((item) => {
      sortNodes(item.children);
    });
  };
  sortNodes(roots);
  return roots;
};

export const removeWorkspacePath = (files: WorkspaceFiles, path: string): WorkspaceFiles => {
  const target = path.endsWith('/') ? path.slice(0, -1) : path;
  return Object.fromEntries(
    Object.entries(files).filter(([filePath]) => filePath !== target && !filePath.startsWith(`${target}/`))
  ) as WorkspaceFiles;
};

export const renameWorkspacePath = (files: WorkspaceFiles, oldPath: string, newPath: string): WorkspaceFiles => {
  const normalizedOldPath = oldPath.endsWith('/') ? oldPath.slice(0, -1) : oldPath;
  const normalizedNewPath = normalizeWorkspacePath(newPath);

  if (normalizedNewPath === normalizedOldPath) return files;
  if (normalizedNewPath.startsWith(`${normalizedOldPath}/`)) {
    throw new Error('A folder cannot be moved into itself.');
  }

  const movedPaths = Object.keys(files).filter(
    (filePath) => filePath === normalizedOldPath || filePath.startsWith(`${normalizedOldPath}/`)
  );
  if (movedPaths.length === 0) throw new Error(`Path does not exist: ${normalizedOldPath}`);

  for (const filePath of movedPaths) {
    const destination = `${normalizedNewPath}${filePath.slice(normalizedOldPath.length)}` as WorkspacePath;
    if (files[destination] && !movedPaths.includes(destination)) {
      throw new Error(`Path already exists: ${destination}`);
    }
  }

  return Object.fromEntries(
    Object.entries(files).map(([filePath, file]) => {
      if (filePath === normalizedOldPath || filePath.startsWith(`${normalizedOldPath}/`)) {
        return [`${normalizedNewPath}${filePath.slice(normalizedOldPath.length)}`, file];
      }
      return [filePath, file];
    })
  ) as WorkspaceFiles;
};

export const isProtectedWorkspacePath = (path: string, protectedPaths: readonly WorkspacePath[]): boolean => {
  const target = path.endsWith('/') ? path.slice(0, -1) : path;
  return protectedPaths.some((protectedPath) => protectedPath === target || protectedPath.startsWith(`${target}/`));
};
