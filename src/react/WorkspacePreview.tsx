import { FileQuestion } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { useEffect, useMemo } from 'react';
import type { TextWorkspaceFile, WorkspaceFile, WorkspacePath, WorkspaceSnapshot } from '../core';
import { useWorkspaceEditorI18n } from './i18n';

export interface WorkspacePreviewProps {
  snapshot: WorkspaceSnapshot;
  activePath: WorkspacePath | null;
  file: WorkspaceFile | undefined;
  /** Open a workspace file referenced by a relative link in the preview. */
  onOpenPath?(path: WorkspacePath): void;
}

export type WorkspacePreviewRenderer = ComponentType<WorkspacePreviewProps>;

const headingTags = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;

const isMarkdownFile = (path: WorkspacePath, file: TextWorkspaceFile) =>
  file.language?.toLowerCase() === 'markdown' || /\.(md|markdown)$/i.test(path);

type PreviewLink =
  | { kind: 'external'; href: string }
  | { kind: 'anchor'; href: string }
  | { kind: 'workspace'; path: WorkspacePath };

const resolveWorkspaceLink = (from: WorkspacePath, href: string): WorkspacePath | undefined => {
  const target = href.split('#')[0]?.split('?')[0] ?? '';
  if (!target) return undefined;
  let decoded: string;
  try {
    decoded = decodeURIComponent(target);
  } catch {
    return undefined;
  }
  const segments = decoded.startsWith('/') ? [] : from.split('/').filter(Boolean).slice(0, -1);
  for (const segment of decoded.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (segments.length === 0) return undefined;
      segments.pop();
    } else segments.push(segment);
  }
  return segments.length ? (`/${segments.join('/')}` as WorkspacePath) : undefined;
};

const resolvePreviewLink = (from: WorkspacePath, href: string): PreviewLink | undefined => {
  const trimmed = href.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return { kind: 'external', href: trimmed };
  if (trimmed.startsWith('#')) return { kind: 'anchor', href: trimmed };
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) || trimmed.startsWith('//')) return undefined;
  const path = resolveWorkspaceLink(from, trimmed);
  return path ? { kind: 'workspace', path } : undefined;
};

interface MarkdownContext {
  path: WorkspacePath;
  snapshot: WorkspaceSnapshot;
  onOpenPath?: ((path: WorkspacePath) => void) | undefined;
}

const renderInlineMarkdown = (value: string, keyPrefix: string, context: MarkdownContext): ReactNode[] => {
  const nodes: ReactNode[] = [];
  const inlinePattern = /(`([^`]+)`)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|(\*\*|__)(.+?)\5|(\*|_)([^*_]+?)\7/g;
  let index = 0;

  for (const match of value.matchAll(inlinePattern)) {
    if (match.index === undefined) continue;
    if (match.index > index) nodes.push(value.slice(index, match.index));

    const key = `${keyPrefix}-${match.index}`;
    if (match[2] !== undefined) {
      nodes.push(<code key={key}>{match[2]}</code>);
    } else if (match[3] !== undefined && match[4] !== undefined) {
      const link = resolvePreviewLink(context.path, match[4]);
      const label = renderInlineMarkdown(match[3], key, context);
      if (link?.kind === 'external') {
        nodes.push(
          <a key={key} href={link.href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            {label}
          </a>
        );
      } else if (link?.kind === 'anchor') {
        nodes.push(
          <a key={key} href={link.href}>
            {label}
          </a>
        );
      } else if (link?.kind === 'workspace') {
        const target = link.path;
        const exists = context.snapshot.files[target] !== undefined;
        nodes.push(
          <button
            key={key}
            type="button"
            className={`workspace-editor__preview-link${exists ? '' : ' is-missing'}`}
            title={target}
            disabled={!exists || !context.onOpenPath}
            onClick={() => context.onOpenPath?.(target)}
          >
            {label}
          </button>
        );
      } else {
        nodes.push(<span key={key}>{label}</span>);
      }
    } else if (match[6] !== undefined) {
      nodes.push(<strong key={key}>{renderInlineMarkdown(match[6], key, context)}</strong>);
    } else if (match[8] !== undefined) {
      nodes.push(<em key={key}>{renderInlineMarkdown(match[8], key, context)}</em>);
    }

    index = match.index + match[0].length;
  }

  if (index < value.length) nodes.push(value.slice(index));
  return nodes;
};

const isMarkdownBlockStart = (line: string) => {
  const trimmed = line.trim();
  return (
    trimmed.startsWith('```') ||
    /^(#{1,6})\s+/.test(trimmed) ||
    /^>\s?/.test(trimmed) ||
    /^([-*+])\s+/.test(trimmed) ||
    /^\d+[.)]\s+/.test(trimmed) ||
    /^([-*_])\1\1+$/.test(trimmed)
  );
};

const renderMarkdownBlocks = (source: string, context: MarkdownContext): ReactNode[] => {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';
    const trimmed = line.trim();
    if (!trimmed) {
      index += 1;
      continue;
    }

    const fence = /^```([\w-]+)?\s*$/.exec(trimmed);
    if (fence) {
      const language = fence[1];
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index]?.trim().startsWith('```')) {
        codeLines.push(lines[index] ?? '');
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push(
        <pre key={`code-${index}`}>
          <code className={language ? `language-${language}` : undefined}>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    const heading = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (heading) {
      const Heading = headingTags[(heading[1]?.length ?? 1) - 1] ?? 'h6';
      blocks.push(
        <Heading key={`heading-${index}`}>
          {renderInlineMarkdown(heading[2] ?? '', `heading-${index}`, context)}
        </Heading>
      );
      index += 1;
      continue;
    }

    if (/^([-*_])\1\1+$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${index}`} />);
      index += 1;
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^>\s?/.test(lines[index]?.trim() ?? '')) {
        quoteLines.push((lines[index] ?? '').trim().replace(/^>\s?/, ''));
        index += 1;
      }
      blocks.push(
        <blockquote key={`quote-${index}`}>{renderMarkdownBlocks(quoteLines.join('\n'), context)}</blockquote>
      );
      continue;
    }

    const unordered = /^([-*+])\s+(.+)$/.exec(trimmed);
    const ordered = /^(\d+)[.)]\s+(.+)$/.exec(trimmed);
    if (unordered || ordered) {
      const items: ReactNode[] = [];
      const List = ordered ? 'ol' : 'ul';
      while (index < lines.length) {
        const item = (
          ordered
            ? /^\d+[.)]\s+(.+)$/.exec(lines[index]?.trim() ?? '')
            : /^[-*+]\s+(.+)$/.exec(lines[index]?.trim() ?? '')
        )?.[1];
        if (item === undefined) break;
        items.push(<li key={`item-${index}`}>{renderInlineMarkdown(item, `item-${index}`, context)}</li>);
        index += 1;
      }
      blocks.push(<List key={`list-${index}`}>{items}</List>);
      continue;
    }

    const paragraphLines = [trimmed];
    index += 1;
    while (index < lines.length && lines[index]?.trim() && !isMarkdownBlockStart(lines[index] ?? '')) {
      paragraphLines.push(lines[index]?.trim() ?? '');
      index += 1;
    }
    blocks.push(
      <p key={`paragraph-${index}`}>{renderInlineMarkdown(paragraphLines.join(' '), `paragraph-${index}`, context)}</p>
    );
  }

  return blocks;
};

const splitFrontmatter = (content: string): { fields: [string, string][]; body: string } => {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(content);
  if (!match) return { fields: [], body: content };
  const fields = (match[1] ?? '')
    .split(/\r?\n/)
    .map((line) => /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line))
    .filter((entry): entry is RegExpExecArray => entry !== null)
    .map((entry): [string, string] => [entry[1] ?? '', (entry[2] ?? '').replace(/^(['"])(.*)\1$/, '$2')]);
  return { fields, body: content.slice(match[0].length) };
};

function MarkdownPreview({ content, context }: { content: string; context: MarkdownContext }) {
  const { fields, body } = splitFrontmatter(content);
  return (
    <div className="workspace-editor__preview-markdown">
      {fields.length > 0 && (
        <dl className="workspace-editor__preview-frontmatter">
          {fields.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {renderMarkdownBlocks(body, context)}
    </div>
  );
}

function BinaryPreview({ file }: { file: Extract<WorkspaceFile, { kind: 'binary' }> }) {
  const text = useWorkspaceEditorI18n();
  const source = useMemo(() => {
    const buffer = file.content.buffer.slice(
      file.content.byteOffset,
      file.content.byteOffset + file.content.byteLength
    ) as ArrayBuffer;
    return URL.createObjectURL(new Blob([buffer], { type: file.mediaType ?? 'application/octet-stream' }));
  }, [file.content, file.mediaType]);

  useEffect(() => () => URL.revokeObjectURL(source), [source]);

  if (file.mediaType?.startsWith('image/')) {
    return <img className="workspace-editor__preview-image" src={source} alt={text.workspacePreview} />;
  }

  return (
    <div className="workspace-editor__empty">
      <strong>{text.previewUnavailable}</strong>
      <span>{text.binarySize(file.content.byteLength)}</span>
    </div>
  );
}

export const defaultWorkspacePreview: WorkspacePreviewRenderer = ({ snapshot, activePath, file, onOpenPath }) => {
  const text = useWorkspaceEditorI18n();
  if (!activePath || !file || file.kind === 'folder') {
    return (
      <div className="workspace-editor__empty">
        <FileQuestion size={30} />
        <span>{text.selectPreviewFile}</span>
      </div>
    );
  }

  if (file.kind === 'binary') return <BinaryPreview file={file} />;

  if (isMarkdownFile(activePath, file)) {
    return <MarkdownPreview content={file.content} context={{ path: activePath, snapshot, onOpenPath }} />;
  }

  if (activePath.toLowerCase().endsWith('.html')) {
    return (
      <iframe
        className="workspace-editor__preview-frame"
        title={text.previewFile(activePath)}
        sandbox=""
        srcDoc={file.content}
      />
    );
  }

  return <pre className="workspace-editor__preview-text">{file.content}</pre>;
};

export function WorkspacePreview(props: WorkspacePreviewProps & { renderer?: WorkspacePreviewRenderer }) {
  const Renderer = props.renderer ?? defaultWorkspacePreview;
  return (
    <Renderer
      snapshot={props.snapshot}
      activePath={props.activePath}
      file={props.file}
      {...(props.onOpenPath ? { onOpenPath: props.onOpenPath } : {})}
    />
  );
}
