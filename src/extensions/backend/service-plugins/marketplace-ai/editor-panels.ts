import english from '../../../../lib/i18n/catalog/en/site';
import { defaultProps as browse } from '../../../site/components/marketplace-react/marketplace-react.props';
import { editorElement as browseElement } from '../../../site/components/marketplace-react/marketplace-react.generated';
import { defaultProps as account } from '../../../site/components/marketplace-account-react/marketplace-account-react.props';
import { editorElement as accountElement } from '../../../site/components/marketplace-account-react/marketplace-account-react.generated';
import { defaultProps as detail } from '../../../site/components/listing-detail-react/listing-detail-react.props';
import { editorElement as detailElement } from '../../../site/components/listing-detail-react/listing-detail-react.generated';
import { defaultProps as create } from '../../../site/components/add-listing-react/add-listing-react.props';
import { editorElement as createElement } from '../../../site/components/add-listing-react/add-listing-react.generated';
import { defaultProps as seller } from '../../../site/components/seller-profile-react/seller-profile-react.props';
import { editorElement as sellerElement } from '../../../site/components/seller-profile-react/seller-profile-react.generated';
import { marketplaceDesign } from '../../../site/components/marketplace-design';
import { layout, widgetPanels, type ComponentId } from '../../../site/widgets/panel-fields';
import { isRecord, validateChanges, widgetField, widgetFields, type Field } from '../../../site/widgets/panel-changes';

const components = {
  marketplace: { defaults: browse, element: browseElement },
  'listing-detail': { defaults: detail, element: detailElement },
  'add-listing': { defaults: create, element: createElement },
  'marketplace-account': { defaults: account, element: accountElement },
  'seller-profile': { defaults: seller, element: sellerElement },
} satisfies Record<ComponentId, { defaults: object; element: typeof browseElement }>;

type Control = Field & {
  label: string;
  panel: string;
  defaultValue: string | boolean | number;
  hint?: string;
};

function widgetControls(component: ComponentId): Control[] {
  return widgetFields(component).map(setting => {
    const { type, key, min, max, step } = widgetField(setting);
    const group = setting.group ?? (type === 'color' ? 'panel.group.colors'
      : type === 'number' ? 'panel.group.layout' : type === 'toggle' ? 'panel.group.visibility'
      : type === 'text' ? 'panel.group.text' : 'panel.group.fonts');
    const { fallback } = setting;
    return {
      key, type, label: String(english[setting.label]), panel: 'Settings > ' + english[group],
      defaultValue: type === 'toggle' ? fallback === 'true' : type === 'number' ? Number(fallback) : fallback,
      ...(type === 'number' && { min, max, step }),
      ...(setting.info && { hint: String(english[setting.info]) }),
    };
  });
}

const layoutKeys: Record<string, string> = {
  cornerRadius: 'editor-radius', fontSize: 'editor-font-size', padding: 'editor-padding', gap: 'editor-gap',
};

function reactControls(component: ComponentId): Control[] {
  const { defaults, element } = components[component];
  const controls: Control[] = [];
  for (const [key, defaultValue] of Object.entries(defaults)) {
    const data = element.data?.[key];
    if (!data) continue;
    const range = layout.find(item => item.key === layoutKeys[key]);
    controls.push({
      key, label: data.displayName || key, defaultValue, panel: 'Settings',
      type: typeof defaultValue === 'boolean' ? 'toggle' : typeof defaultValue === 'number' ? 'number' : 'text',
      ...(range && { min: range.min, max: range.max, step: 1 }),
    });
  }
  for (const [key, property] of Object.entries(marketplaceDesign)) {
    controls.push({
      key, label: property.displayName, type: property.cssPropertyType, panel: 'Design',
      defaultValue: 'defaultValue' in property ? property.defaultValue : '',
    });
  }
  return controls;
}

const guidance = 'These are factory defaults. No live values were read or changed. Empty text uses the marketplace language. ' +
  'Use booleans for visibility, whole pixels within the indicated range and step, up to 300 characters of plain text, hex colors or transparent. ' +
  'Use a family name for fontFamily, a CSS font like 600 18px Arial for font, or an empty string to reset a font.';

export function editorPanels(payload: unknown) {
  if (!isRecord(payload) || Object.keys(payload).some(key => !['component', 'target', 'changes'].includes(key))) {
    throw new Error('Expected component, target and optional changes.');
  }
  const { component, target = 'react', changes } = payload;
  if (target !== 'react' && target !== 'widget') throw new Error('Choose react or widget.');
  const ids = Object.keys(components) as ComponentId[];
  if (component === undefined && changes === undefined) {
    return {
      components: ids.map(id => ({ id, name: english[widgetPanels[id].widgetTitle] })),
      instructions: 'Choose a component id. Use react for native Settings and Design or widget for a custom widget Settings panel.',
    };
  }
  const id = ids.find(key => key === component);
  if (!id) throw new Error('Choose one of the marketplace component IDs.');
  const controls = target === 'widget' ? widgetControls(id) : reactControls(id);
  const name = english[widgetPanels[id].widgetTitle];
  const instructions = target === 'widget'
    ? `Select the ${name} widget and open Settings. To prepare changes, call this tool with target widget and a changes object. Give the user the exact widgetJson to paste into Aria suggestions for review and application.`
    : `Select ${components[id].element.displayName} in the editor. Guide the user to change each listed control in its panel. Widget JSON only works for custom widgets.`;
  const result = { component: id, target, instructions: guidance + ' ' + instructions };
  if (changes === undefined) return { ...result, controls };
  const selected = validateChanges(controls, changes);
  return {
    ...result,
    controls: selected.map(({ field, value }) => ({ ...field, suggestedValue: value })),
    ...(target === 'widget' && { widgetJson: JSON.stringify({ component: id, changes }) }),
  };
}
