import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';

/**
 * The listing description editor (Tiptap), shared by the site's Sell form and the dashboard.
 * Only the formatting the server keeps is enabled (see sanitizeRichText): paragraphs, line breaks,
 * bold, italic, underline and lists. Anything else pasted in is dropped by the editor's schema.
 */
export interface DescriptionTool {
  id: string; label: string; glyph: string;
  run: (editor: Editor) => void;
  isActive: (editor: Editor) => boolean;
}

export const DESCRIPTION_TOOLS: DescriptionTool[] = [
  { id: 'bold', label: 'Bold', glyph: '<strong>B</strong>', run: (editor) => editor.chain().focus().toggleBold().run(), isActive: (editor) => editor.isActive('bold') },
  { id: 'italic', label: 'Italic', glyph: '<em>I</em>', run: (editor) => editor.chain().focus().toggleItalic().run(), isActive: (editor) => editor.isActive('italic') },
  { id: 'underline', label: 'Underline', glyph: '<u>U</u>', run: (editor) => editor.chain().focus().toggleUnderline().run(), isActive: (editor) => editor.isActive('underline') },
  { id: 'bulletList', label: 'Bulleted list', glyph: '• List', run: (editor) => editor.chain().focus().toggleBulletList().run(), isActive: (editor) => editor.isActive('bulletList') },
  { id: 'orderedList', label: 'Numbered list', glyph: '1. List', run: (editor) => editor.chain().focus().toggleOrderedList().run(), isActive: (editor) => editor.isActive('orderedList') },
];

export interface DescriptionEditorOptions {
  element: HTMLElement;
  /** Initial HTML (see richTextForEditor for older plain-text descriptions). */
  content: string;
  placeholder?: string;
  /** id of the element that labels the editor. */
  labelledBy?: string;
  className?: string;
  onUpdate?: (html: string) => void;
  /** Called whenever the selection or content changes, e.g. to refresh toolbar states. */
  onStateChange?: (editor: Editor) => void;
}

export function createDescriptionEditor({ element, content, placeholder, labelledBy, className, onUpdate, onStateChange }: DescriptionEditorOptions): Editor {
  return new Editor({
    element,
    content,
    extensions: [
      StarterKit.configure({
        heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, strike: false, link: false,
      }),
      Placeholder.configure({ placeholder: placeholder ?? '' }),
    ],
    editorProps: {
      attributes: {
        role: 'textbox', 'aria-multiline': 'true',
        ...(labelledBy ? { 'aria-labelledby': labelledBy } : {}),
        ...(className ? { class: className } : {}),
      },
    },
    onUpdate: ({ editor }) => { onUpdate?.(editor.isEmpty ? '' : editor.getHTML()); onStateChange?.(editor); },
    onSelectionUpdate: ({ editor }) => onStateChange?.(editor),
    onFocus: ({ editor }) => onStateChange?.(editor),
    onCreate: ({ editor }) => onStateChange?.(editor),
  });
}

/** The editor's HTML, or '' when it holds nothing but an empty paragraph. */
export const descriptionHtml = (editor: Editor | null | undefined) => (!editor || editor.isEmpty ? '' : editor.getHTML());
