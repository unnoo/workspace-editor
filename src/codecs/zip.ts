import JSZip from 'jszip';
import { normalizeWorkspacePath, type WorkspaceCodec, type WorkspaceFile, type WorkspaceFiles } from '../core';

const ignoredEntries = ['__MACOSX', '.DS_Store'];
const textDecoder = new TextDecoder('utf-8', { fatal: true });

const decodeText = (content: Uint8Array): string | undefined => {
  if (content.includes(0)) return undefined;
  try {
    return textDecoder.decode(content);
  } catch {
    return undefined;
  }
};

const languageFromPath = (path: string): string | undefined => {
  const extension = path.split('.').pop()?.toLowerCase();
  const languages: Record<string, string> = {
    css: 'css',
    htm: 'html',
    html: 'html',
    js: 'javascript',
    json: 'json',
    jsx: 'javascript',
    md: 'markdown',
    markdown: 'markdown',
    py: 'python',
    ts: 'typescript',
    tsx: 'typescript',
    yaml: 'yaml',
    yml: 'yaml',
  };
  return extension ? languages[extension] : undefined;
};

const shouldIgnore = (path: string) => ignoredEntries.some((entry) => path.includes(entry));

export interface ZipWorkspaceCodecOptions {
  /** Maximum number of entries in the archive. Default 1000. */
  maxEntries?: number;
  /** Maximum total uncompressed size in bytes. Default 25 MiB. */
  maxTotalBytes?: number;
  /** Skip entries whose path matches. */
  ignore?: (path: string) => boolean;
}

const uncompressedSize = (entry: JSZip.JSZipObject): number | undefined => {
  const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
  return typeof size === 'number' ? size : undefined;
};

export const createZipWorkspaceCodec = ({
  maxEntries = 1000,
  maxTotalBytes = 25 * 1024 * 1024,
  ignore,
}: ZipWorkspaceCodecOptions = {}): WorkspaceCodec<Blob | ArrayBuffer | Uint8Array, Blob> => ({
  id: 'zip',
  async decode(input) {
    const archive = await JSZip.loadAsync(input);
    const files: WorkspaceFiles = {};
    const entries = Object.values(archive.files).filter(
      (entry) => !shouldIgnore(entry.name) && !(ignore?.(entry.name) ?? false)
    );
    if (entries.length > maxEntries) {
      throw new Error(`Archive has ${entries.length} entries; the limit is ${maxEntries}.`);
    }
    const declaredBytes = entries.reduce((total, entry) => total + (uncompressedSize(entry) ?? 0), 0);
    if (declaredBytes > maxTotalBytes) {
      throw new Error(`Archive expands to ${declaredBytes} bytes; the limit is ${maxTotalBytes}.`);
    }
    let readBytes = 0;

    await Promise.all(
      entries.map(async (entry) => {
        const path = normalizeWorkspacePath(entry.name);
        if (entry.dir) {
          files[path] = { kind: 'folder' };
          return;
        }
        const bytes = await entry.async('uint8array');
        readBytes += bytes.byteLength;
        if (readBytes > maxTotalBytes) {
          throw new Error(`Archive expands beyond ${maxTotalBytes} bytes.`);
        }
        const text = decodeText(bytes);
        const language = languageFromPath(path);
        const file: WorkspaceFile =
          text === undefined
            ? { kind: 'binary', content: bytes }
            : {
                kind: 'text',
                content: text,
                ...(language ? { language } : {}),
              };
        files[path] = file;
      })
    );

    return { files };
  },
  async encode(snapshot) {
    const archive = new JSZip();
    Object.entries(snapshot.files).forEach(([path, file]) => {
      if (file.kind === 'folder') archive.folder(path.slice(1));
      else archive.file(path.slice(1), file.content);
    });
    return archive.generateAsync({
      type: 'blob',
      mimeType: 'application/zip',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
  },
});

export const zipWorkspaceCodec = createZipWorkspaceCodec();
