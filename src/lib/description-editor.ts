import SUNEDITOR from 'suneditor';
import list from 'suneditor/src/plugins/submenu/list';
import sunEditorCss from 'suneditor/dist/css/suneditor.min.css?inline';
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
  // Wix's component manifest parser rejects SunEditor's legacy alpha(opacity=...) filters.
  // Keep its stylesheet out of the component CSS and load it once per editor document.
  const { ownerDocument } = element;
  if (!ownerDocument.head.querySelector('style[data-marketplace-suneditor]')) {
    const style = ownerDocument.createElement('style');
    style.dataset.marketplaceSuneditor = '';
    style.textContent = sunEditorCss;
    ownerDocument.head.append(style);
  }
  const editor = SUNEDITOR.create(element, {
    value: content,
    plugins: [list], // SunEditor only ships the basic commands; the list button is a plugin.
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
