import { colors, fonts, GENERAL_FONT, layout, widgetPanels, type ComponentId, type Setting } from './panel-fields';

export const maxProposalLength = 8192;
export type Field = {
  key: string;
  type: 'text' | 'toggle' | 'number' | 'color' | 'font' | 'fontFamily';
  min?: number;
  max?: number;
  step?: number;
};

export function widgetFields(component: ComponentId): Setting[] {
  return [...colors, ...layout, ...fonts, ...widgetPanels[component].sections];
}

export function widgetField(setting: Setting): Field {
  return {
    ...setting,
    type: setting.key === GENERAL_FONT ? 'fontFamily' : setting.type ?? 'text',
  };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Aria can suggest a font family or a simple size/weight shorthand. The native
// picker still accepts the full set of Wix theme values.
const family = /^[\p{L}\p{N}][\p{L}\p{N} -]{0,63}$/u;
function validValue(field: Field, value: unknown) {
  switch (field.type) {
    case 'toggle': return typeof value === 'boolean';
    case 'number': {
      const min = field.min ?? 0;
      return typeof value === 'number' && Number.isInteger(value) && value >= min &&
        value <= (field.max ?? 100) && (value - min) % (field.step ?? 1) === 0;
    }
    case 'text': return typeof value === 'string' && value.length <= 300 && !/[<>\p{Cc}\p{Cf}]/u.test(value);
    case 'color': return typeof value === 'string' && /^(transparent|#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8}))$/i.test(value);
    case 'fontFamily': return typeof value === 'string' && (value === '' || family.test(value));
    case 'font': {
      if (typeof value !== 'string') return false;
      if (value === '') return true;
      const match = /^(?:[1-9]00 )?(?:[89]|[1-8]\d|9[0-6])px (.+)$/.exec(value);
      return !!match?.[1] && family.test(match[1]);
    }
  }
}

export function validateChanges<T extends Field>(fields: T[], changes: unknown) {
  if (!isRecord(changes) || !Object.keys(changes).length) throw new Error('Provide at least one setting.');
  if (JSON.stringify(changes).length > maxProposalLength - 100) throw new Error('Split these changes into smaller groups.');
  return Object.entries(changes).map(([key, value]) => {
    const field = fields.find(item => item.key === key);
    if (!field) throw new Error('Unknown setting. Look up the keys for this component first.');
    if (!validValue(field, value)) throw new Error(`Invalid value for ${field.key}. Check the type and allowed values.`);
    return { field, value: String(value) };
  });
}

export function parseWidgetProposal(component: ComponentId, source: string) {
  if (source.length > maxProposalLength) throw new Error('Proposal too long.');
  const proposal: unknown = JSON.parse(source);
  if (!isRecord(proposal) || proposal.component !== component || Object.keys(proposal).length !== 2) {
    throw new Error('Expected a proposal for this widget.');
  }
  const fields = widgetFields(component).map(setting => ({ ...widgetField(setting), label: setting.label }));
  return validateChanges(fields, proposal.changes);
}
