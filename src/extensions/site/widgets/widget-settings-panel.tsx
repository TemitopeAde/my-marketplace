import type { DisplayKey } from '../../../lib/widget-display';
import React, { type FC, useCallback, useEffect, useRef, useState } from 'react';
import { inputs, widget } from '@wix/editor';
import { Accordion, Box, Button, Checkbox, Dropdown, FillPreview, FormField, InfoIcon, Input, SidePanel, Text, WixDesignSystemProvider } from '@wix/design-system';
import { describeEditorFont, FONT_GROUPS, isLegacyDefaultCopy, parseEditorFont } from '../../../lib/widget-editor-settings';
import { intlTag } from '../../../lib/i18n/locales';
import { t, type MessageKey } from '../../../lib/i18n';
import { useSiteLocale } from '../../../lib/i18n/react';
import '@wix/design-system/styles.global.css';

/**
 * One panel field. `label` and `info` (a tooltip next to the label) are message keys, so the panel
 * follows the marketplace language chosen in the dashboard.
 */
export type Setting = {
  group?: MessageKey;
  key: string; label: MessageKey; fallback: string; info?: MessageKey; type?: 'color' | 'font' | 'number' | 'toggle';
  /** Text fields only: the widget's own text, shown as the placeholder while the field is empty. */
  defaultText?: MessageKey;
  /** Number fields only: the dropdown offers min to max in steps (same limits the widget enforces). */
  min?: number; max?: number; step?: number;
};

/** Dropdown options for a number field, in px. Keeps a saved in-range value that falls between steps. */
function numberOptions({ min = 0, max = 100, step = 1 }: Setting, current: number) {
  const values = new Set<number>();
  for (let value = min; value <= max; value += step) values.add(value);
  if (Number.isFinite(current) && current >= min && current <= max) values.add(current);
  return [...values].sort((a, b) => a - b).map((value) => ({ id: String(value), value: `${value}px` }));
}

const colors: Setting[] = [
  { key: 'editor-accent', label: 'panel.color.accent', fallback: '#4f46e5', type: 'color', info: 'panel.color.accentInfo' },
  { key: 'editor-accent-hover', label: 'panel.color.accentHover', fallback: '#4338ca', type: 'color', info: 'panel.color.accentHoverInfo' },
  { key: 'editor-accent-soft', label: 'panel.color.accentSoft', fallback: '#eef2ff', type: 'color', info: 'panel.color.accentSoftInfo' },
  { key: 'editor-text', label: 'panel.color.text', fallback: '#0f172a', type: 'color', info: 'panel.color.textInfo' },
  { key: 'editor-muted', label: 'panel.color.muted', fallback: '#64748b', type: 'color', info: 'panel.color.mutedInfo' },
  { key: 'editor-page', label: 'panel.color.page', fallback: 'transparent', type: 'color', info: 'panel.color.pageInfo' },
  { key: 'editor-surface', label: 'panel.color.surface', fallback: '#ffffff', type: 'color', info: 'panel.color.surfaceInfo' },
  { key: 'editor-border', label: 'panel.color.border', fallback: '#e2e8f0', type: 'color', info: 'panel.color.borderInfo' },
];

const layout: Setting[] = [
  { key: 'editor-radius', label: 'panel.layout.radius', fallback: '14', type: 'number', min: 0, max: 32, step: 2, info: 'panel.layout.radiusInfo' },
  { key: 'editor-font-size', label: 'panel.layout.fontSize', fallback: '15', type: 'number', min: 12, max: 24, step: 1, info: 'panel.layout.fontSizeInfo' },
  { key: 'editor-padding', label: 'panel.layout.padding', fallback: '24', type: 'number', min: 0, max: 48, step: 4, info: 'panel.layout.paddingInfo' },
  { key: 'editor-gap', label: 'panel.layout.gap', fallback: '16', type: 'number', min: 4, max: 40, step: 2, info: 'panel.layout.gapInfo' },
];

/** General font first (applies everywhere), then one optional font per element group. */
const GENERAL_FONT = 'editor-font-family';
const FONT_INFO: Record<(typeof FONT_GROUPS)[number]['key'], MessageKey> = {
  title: 'panel.font.titleInfo',
  section: 'panel.font.sectionInfo',
  listing: 'panel.font.listingInfo',
  price: 'panel.font.priceInfo',
  button: 'panel.font.buttonInfo',
  input: 'panel.font.inputInfo',
  label: 'panel.font.labelInfo',
};
const fonts: Setting[] = [
  { key: GENERAL_FONT, label: 'panel.font.general', fallback: '', type: 'font', info: 'panel.font.generalInfo' },
  ...FONT_GROUPS.map(({ key, label }): Setting => ({ key: `editor-font-${key}`, label, fallback: '', type: 'font', info: FONT_INFO[key] })),
];

export function toggles(group: MessageKey, ...keys: DisplayKey[]): Setting[] {
  return keys.map((key) => ({
    key: 'editor-show-' + key, group, type: 'toggle', fallback: 'true',
    label: ('panel.element.' + key.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())) as MessageKey,
  }));
}

export const cardSettings = toggles('panel.group.cards',
  'card-images', 'card-arrows', 'card-counter', 'card-title', 'card-price', 'card-location', 'card-save', 'card-cart', 'card-badges');

const Panel: FC<{ widgetTitle: MessageKey; sections?: Setting[] }> = ({ widgetTitle, sections = [] }) => {
  const { locale } = useSiteLocale();
  const [values, setValues] = useState<Record<string, string>>({});
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const text = sections.filter((setting) => setting.type !== 'toggle');
  const visibility = sections.filter((setting) => setting.type === 'toggle');
  const groups = [
    { title: t('panel.group.colors'), items: colors },
    { title: t('panel.group.layout'), items: layout },
    { title: t('panel.group.fonts'), items: fonts },
    { title: t('panel.group.text'), items: text },
    ...Array.from(new Set(visibility.map((field) => field.group ?? 'panel.group.visibility')), (group) => ({
      title: t(group), items: visibility.filter((field) => (field.group ?? 'panel.group.visibility') === group),
    })),
  ].filter((group) => group.items.length);
  const settings = groups.flatMap((group) => group.items);

  useEffect(() => {
    void Promise.all(settings.map(async (setting) => {
      try {
        const value = await widget.getProp(setting.key);
        // Old English defaults count as "not customised", so the field shows the translated default instead.
        const shown = setting.defaultText && isLegacyDefaultCopy(value) ? '' : value;
        setValues((current) => (setting.key in current ? current : { ...current, [setting.key]: shown || setting.fallback }));
      } catch (error) { console.error(`Failed to load ${setting.key}:`, error); }
    }));
  }, []);

  const update = useCallback((key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    writeQueue.current = writeQueue.current.then(async () => {
      await widget.setProp(key, value);
      await widget.getProp(key);
    }).catch((error) => console.error(`Failed to save ${key}:`, error));
  }, []);

  const renderField = (setting: Setting) => {
    const value = values[setting.key] ?? setting.fallback;
    const label = t(setting.label), info = setting.info ? t(setting.info) : undefined;
    switch (setting.type) {
      case 'toggle':
        return <Box gap="SP1" verticalAlign="middle">
          <Checkbox checked={value !== 'false'} onChange={(event) => update(setting.key, String(event.currentTarget.checked))}>{label}</Checkbox>
          {info && <InfoIcon content={info} />}
        </Box>;
      case 'color':
        return <FormField label={label} infoContent={info} labelPlacement="left" stretchContent={false}>
          <FillPreview fill={value} aria-label={t('panel.changeColor', { name: label })}
            onClick={() => void inputs.selectColor(value, { onChange: (next) => { if (next) update(setting.key, next); } })} />
        </FormField>;
      case 'font': {
        const font = parseEditorFont(value);
        const isGeneral = setting.key === GENERAL_FONT;
        // An element group without its own font follows the general font; open the picker from it.
        const startFont = font ?? (isGeneral ? null : parseEditorFont(values[GENERAL_FONT]));
        return <FormField label={label} infoContent={info}>
          <Box direction="vertical" gap="SP1">
            <Text size="small" secondary ellipsis>{describeEditorFont(font) || t(isGeneral ? 'panel.font.themeDefault' : 'panel.font.sameAsGeneral')}</Text>
            <Box gap="SP2">
              <Button size="small" priority="secondary" onClick={() => void inputs.selectFont(startFont ?? undefined, {
                onChange: (next) => update(setting.key, JSON.stringify({ font: next.font, textDecoration: next.textDecoration || '' })),
              })}>{t('panel.font.change')}</Button>
              {font && <Button size="small" skin="light" onClick={() => update(setting.key, '')}>{t('panel.reset')}</Button>}
            </Box>
          </Box>
        </FormField>;
      }
      case 'number':
        return <FormField label={label} infoContent={info}>
          <Dropdown size="small" options={numberOptions(setting, Number(value))} selectedId={value}
            onSelect={(option) => update(setting.key, String(option.id))} />
        </FormField>;
      default:
        return <FormField label={label} infoContent={info} statusMessage={setting.defaultText ? t('panel.copyHint') : undefined}>
          <Input value={value} placeholder={setting.defaultText ? t(setting.defaultText) : undefined}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => update(setting.key, event.target.value)} />
        </FormField>;
    }
  };

  return <WixDesignSystemProvider locale={intlTag(locale)}>
    <SidePanel width="320" height="100vh">
      <SidePanel.Content noPadding stretchVertically>
        <SidePanel.Field><h3 style={{ margin: '16px 16px 4px' }}>{t('panel.title', { widget: t(widgetTitle) })}</h3></SidePanel.Field>
        <Accordion multiple skin="light" size="small" hideShadow items={groups.map((group, index) => ({
          title: group.title,
          initiallyOpen: index === 0,
          children: <Box direction="vertical" gap="SP4">
            {group.items.map((setting) => <Box key={setting.key} direction="vertical">{renderField(setting)}</Box>)}
          </Box>,
        }))} />
      </SidePanel.Content>
    </SidePanel>
  </WixDesignSystemProvider>;
};

export default Panel;
