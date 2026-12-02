import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';
import { yaml, yamlFrontmatter } from '@codemirror/lang-yaml';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { tags } from '@lezer/highlight';
import { EditorView } from '@uiw/react-codemirror';

/** Markdown headings and links stay readable as source text: weight and color, no underline. */
const markdownSourceHighlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.heading, fontWeight: '600', color: 'var(--workspace-editor-text)' },
    { tag: tags.link, color: 'var(--workspace-editor-accent)' },
    { tag: tags.url, color: 'var(--workspace-editor-muted)' },
    { tag: tags.emphasis, fontStyle: 'italic' },
    { tag: tags.strong, fontWeight: '600' },
    { tag: tags.strikethrough, textDecoration: 'line-through' },
    { tag: [tags.processingInstruction, tags.contentSeparator, tags.meta], color: 'var(--workspace-editor-muted)' },
    { tag: tags.monospace, color: 'var(--workspace-editor-modified)' },
    { tag: [tags.propertyName, tags.definition(tags.propertyName)], color: 'var(--workspace-editor-accent)' },
    { tag: [tags.string, tags.content], color: 'var(--workspace-editor-text)' },
  ])
);

export const languageExtensionForPath = (path: string, language?: string): Extension[] => {
  const normalizedLanguage = language?.toLowerCase();
  if (normalizedLanguage === 'markdown' || /\.(md|markdown)$/i.test(path)) {
    return [yamlFrontmatter({ content: markdown() }), markdownSourceHighlight, EditorView.lineWrapping];
  }
  if (normalizedLanguage === 'json' || /\.json$/i.test(path)) return [json()];
  if (normalizedLanguage === 'yaml' || /\.(yaml|yml)$/i.test(path)) return [yaml()];
  if (normalizedLanguage === 'css' || /\.css$/i.test(path)) return [css()];
  if (normalizedLanguage === 'html' || /\.html?$/i.test(path)) return [html()];
  if (normalizedLanguage === 'python' || /\.py$/i.test(path)) return [python()];
  if (normalizedLanguage === 'typescript' || /\.(ts|tsx)$/i.test(path)) {
    return [javascript({ jsx: /\.tsx$/i.test(path), typescript: true })];
  }
  if (normalizedLanguage === 'javascript' || /\.(js|jsx)$/i.test(path)) {
    return [javascript({ jsx: /\.jsx$/i.test(path) })];
  }
  return [];
};
