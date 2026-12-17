import SUNEDITOR from 'suneditor';
import 'suneditor/dist/css/suneditor.min.css';
import { richTextToPlain } from './rich-text';

export interface DescriptionEditor {
  readonly isEmpty: boolean;
  getHTML(): string;
  destroy(): void;
}

export interface DescriptionEditorOptions {
  element: HTMLTextAreaElement;
  content: string;
  placeholder?: string | (() => string);
  labelledBy?: string;
  onUpdate?: (html: string) => void;
}

/** SunEditor supplies the complete toolbar and editing surface for listing descriptions. */
export function createDescriptionEditor({ element, content, placeholder, labelledBy, onUpdate }: DescriptionEditorOptions): DescriptionEditor {
  const editor = SUNEDITOR.create(element, {
    value: content,
    buttonList: [['undo', 'redo'], ['bold', 'italic', 'underline'], ['list']],
    defaultTag: 'p',
    strictMode: true,
    strictHTMLValidation: true,
    addTagsWhitelist: 'b|strong|i|em|u|ul|ol|li|p|div|br',
    pasteTagsWhitelist: 'b|strong|i|em|u|ul|ol|li|p|div|br',
    width: '100%',
    height: 'auto',
    minHeight: '140px',
    maxHeight: '420px',
    resizingBar: false,
    showPathLabel: false,
    stickyToolbar: -1,
    placeholder: typeof placeholder === 'function' ? placeholder() : placeholder,
  });
  editor.onChange = (html) => onUpdate?.(html);

  const editable = editor.getContext().element.wysiwyg;
  editable.setAttribute('role', 'textbox');
  editable.setAttribute('aria-multiline', 'true');
  if (labelledBy) editable.setAttribute('aria-labelledby', labelledBy);

  return {
    get isEmpty() { return !richTextToPlain(editor.getContents(true)).trim(); },
    getHTML: () => editor.getContents(true),
    destroy: () => editor.destroy(),
  };
}
