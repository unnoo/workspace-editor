import { foldGutter } from '@codemirror/language';
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { FileQuestion } from 'lucide-react';
import { forwardRef, useMemo } from 'react';
import type { TextWorkspaceFile, WorkspacePath } from '../core';
import { useWorkspaceEditorI18n } from './i18n';
import { languageExtensionForPath } from './languages';

const workspaceFoldGutter = foldGutter({
  markerDOM(open) {
    const marker = document.createElement('span');
    marker.className = `workspace-editor__fold-marker${open ? ' is-open' : ''}`;
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('focusable', 'false');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'm9 18 6-6-6-6');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2.4');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    icon.append(path);
    marker.append(icon);
    return marker;
  },
});

interface CodeEditorProps {
  path: WorkspacePath | null;
  file: TextWorkspaceFile | undefined;
  readOnly: boolean;
  onChange(content: string): void;
  onSave?(): void;
  theme: 'light' | 'dark';
}

export const CodeEditor = forwardRef<ReactCodeMirrorRef, CodeEditorProps>(function CodeEditor(
  { path, file, readOnly, onChange, onSave, theme },
  ref
) {
  const text = useWorkspaceEditorI18n();
  const extensions = useMemo(
    () => (path ? [...languageExtensionForPath(path, file?.language), workspaceFoldGutter] : []),
    [file?.language, path]
  );

  if (!path || !file) {
    return (
      <div className="workspace-editor__empty">
        <FileQuestion size={34} />
        <span>{text.selectTextFile}</span>
      </div>
    );
  }

  return (
    <CodeMirror
      ref={ref}
      key={path}
      value={file.content}
      height="100%"
      editable={!readOnly}
      theme={theme}
      extensions={extensions}
      basicSetup={{
        autocompletion: true,
        bracketMatching: true,
        closeBrackets: true,
        foldGutter: false,
        highlightActiveLine: !readOnly,
        highlightActiveLineGutter: !readOnly,
        lineNumbers: true,
      }}
      onChange={onChange}
      onKeyDown={(event) => {
        if (!readOnly && onSave && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
          event.preventDefault();
          onSave();
        }
      }}
    />
  );
});
