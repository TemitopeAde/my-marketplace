import React, { type FC, useCallback, useEffect, useRef, useState } from 'react';
import { inputs, widget } from '@wix/editor';
import { Accordion, Box, Button, Checkbox, Dropdown, FillPreview, FormField, InfoIcon, Input, SidePanel, Text, WixDesignSystemProvider } from '@wix/design-system';
import { describeEditorFont, FONT_GROUPS, parseEditorFont } from '../../../lib/widget-editor-settings';
import '@wix/design-system/styles.global.css';

/** One panel field. `info` is shown as a tooltip next to the field label. */
export type Setting = {
  key: string; label: string; fallback: string; info?: string; type?: 'color' | 'font' | 'number' | 'toggle';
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
  { key: 'editor-accent', label: 'Accent color', fallback: '#4f46e5', type: 'color', info: 'Main brand color for primary buttons, links, active states and highlights.' },
  { key: 'editor-accent-hover', label: 'Accent hover color', fallback: '#4338ca', type: 'color', info: 'Accent color shown when visitors hover over primary buttons. Usually a slightly darker accent.' },
  { key: 'editor-accent-soft', label: 'Accent tint', fallback: '#eef2ff', type: 'color', info: 'Light version of the accent, used behind icons, notices and selected items.' },
  { key: 'editor-text', label: 'Text color', fallback: '#0f172a', type: 'color', info: 'Color of titles, prices and body text.' },
  { key: 'editor-muted', label: 'Secondary text color', fallback: '#64748b', type: 'color', info: 'Color of less important text such as locations, dates, hints and labels.' },
  { key: 'editor-page', label: 'Widget background', fallback: 'transparent', type: 'color', info: "Background behind the whole widget. Transparent by default, so the page's own background shows through." },
  { key: 'editor-surface', label: 'Card and field background', fallback: '#ffffff', type: 'color', info: 'Background of cards, listing tiles, buttons and form fields.' },
  { key: 'editor-border', label: 'Border color', fallback: '#e2e8f0', type: 'color', info: 'Color of card outlines, field borders and dividers.' },
];

const layout: Setting[] = [
  { key: 'editor-radius', label: 'Corner radius', fallback: '14', type: 'number', min: 0, max: 32, step: 2, info: 'How rounded cards, images, buttons and fields are, from 0 (square) to 32.' },
  { key: 'editor-font-size', label: 'Text size', fallback: '15', type: 'number', min: 12, max: 24, step: 1, info: 'Base text size from 12 to 24. Headings, prices and labels scale with it unless they have their own font.' },
  { key: 'editor-padding', label: 'Widget padding', fallback: '24', type: 'number', min: 0, max: 48, step: 4, info: 'Space between the edge of the widget and its content, from 0 to 48.' },
  { key: 'editor-gap', label: 'Element spacing', fallback: '16', type: 'number', min: 4, max: 40, step: 2, info: 'Space between cards and sections, from 4 to 40.' },
];

/** General font first (applies everywhere), then one optional font per element group. */
const GENERAL_FONT = 'editor-font-family';
const FONT_INFO: Record<(typeof FONT_GROUPS)[number]['key'], string> = {
  title: 'Large titles, such as the listing name, seller name and banner title. Overrides the general font.',
  section: 'Headings above sections, such as "Details", "Location" and form sections. Overrides the general font.',
  listing: 'Listing names on cards and in the seller\'s listings. Overrides the general font.',
  price: 'Prices on listing cards and on the listing page. Overrides the general font.',
  button: 'Text on buttons, filter chips and tabs. Overrides the general font.',
  input: 'Text typed into search boxes, text fields and dropdowns. Overrides the general font.',
  label: 'Field labels, filter labels and small uppercase labels. Overrides the general font.',
};
const fonts: Setting[] = [
  { key: GENERAL_FONT, label: 'General font (all text)', fallback: '', type: 'font',
    info: 'Font for body text. Its typeface also applies to every element below that has no font of its own.' },
  ...FONT_GROUPS.map(({ key, label }): Setting => ({ key: `editor-font-${key}`, label, fallback: '', type: 'font', info: FONT_INFO[key] })),
];

const Panel: FC<{ widgetTitle: string; sections?: Setting[] }> = ({ widgetTitle, sections = [] }) => {
  const [values, setValues] = useState<Record<string, string>>({});
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const text = sections.filter((setting) => setting.type !== 'toggle');
  const visibility = sections.filter((setting) => setting.type === 'toggle');
  const groups = [
    { title: 'Colors', items: colors },
    { title: 'Layout and spacing', items: layout },
    { title: 'Fonts', items: fonts },
    { title: 'Text', items: text },
    { title: 'Show or hide', items: visibility },
  ].filter((group) => group.items.length);
  const settings = groups.flatMap((group) => group.items);

  useEffect(() => {
    void Promise.all(settings.map(async (setting) => {
      try {
        const value = await widget.getProp(setting.key);
        setValues((current) => ({ ...current, [setting.key]: value ?? setting.fallback }));
      } catch (error) { console.error(`Failed to load ${setting.label}:`, error); }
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
    switch (setting.type) {
      case 'toggle':
        return <Box gap="SP1" verticalAlign="middle">
          <Checkbox checked={value !== 'false'} onChange={(event) => update(setting.key, String(event.currentTarget.checked))}>{setting.label}</Checkbox>
          {setting.info && <InfoIcon content={setting.info} />}
        </Box>;
      case 'color':
        return <FormField label={setting.label} infoContent={setting.info} labelPlacement="left" stretchContent={false}>
          <FillPreview fill={value} aria-label={`Change ${setting.label.toLowerCase()}`}
            onClick={() => void inputs.selectColor(value, { onChange: (next) => { if (next) update(setting.key, next); } })} />
        </FormField>;
      case 'font': {
        const font = parseEditorFont(value);
        const isGeneral = setting.key === GENERAL_FONT;
        // An element group without its own font follows the general font; open the picker from it.
        const startFont = font ?? (isGeneral ? null : parseEditorFont(values[GENERAL_FONT]));
        return <FormField label={setting.label} infoContent={setting.info}>
          <Box direction="vertical" gap="SP1">
            <Text size="small" secondary ellipsis>{describeEditorFont(font) || (isGeneral ? 'Theme default' : 'Same as general font')}</Text>
            <Box gap="SP2">
              <Button size="small" priority="secondary" onClick={() => void inputs.selectFont(startFont ?? undefined, {
                onChange: (next) => update(setting.key, JSON.stringify({ font: next.font, textDecoration: next.textDecoration || '' })),
              })}>Change font</Button>
              {font && <Button size="small" skin="light" onClick={() => update(setting.key, '')}>Reset</Button>}
            </Box>
          </Box>
        </FormField>;
      }
      case 'number':
        return <FormField label={setting.label} infoContent={setting.info}>
          <Dropdown size="small" options={numberOptions(setting, Number(value))} selectedId={value}
            onSelect={(option) => update(setting.key, String(option.id))} />
        </FormField>;
      default:
        return <FormField label={setting.label} infoContent={setting.info}>
          <Input value={value}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => update(setting.key, event.target.value)} />
        </FormField>;
    }
  };

  return <WixDesignSystemProvider>
    <SidePanel width="320" height="100vh">
      <SidePanel.Content noPadding stretchVertically>
        <SidePanel.Field><h3 style={{ margin: '16px 16px 4px' }}>{widgetTitle} appearance</h3></SidePanel.Field>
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
