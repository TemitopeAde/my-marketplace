import { AriaProposal, type WidgetChanges } from './aria-proposal';
import { widgetPanels, colors, layout, fonts, GENERAL_FONT, type Setting, type ComponentId } from './panel-fields';
import React, { type FC, useCallback, useEffect, useRef, useState } from 'react';
import { inputs, widget } from '@wix/editor';
import { Accordion, Box, Button, Checkbox, Dropdown, FillPreview, FormField, InfoIcon, Input, SidePanel, Text, WixDesignSystemProvider } from '@wix/design-system';
import { describeEditorFont, isLegacyDefaultCopy, parseEditorFont } from '../../../lib/widget-editor-settings';
import { intlTag } from '../../../lib/i18n/locales';
import { t, type MessageKey } from '../../../lib/i18n';
import { useSiteLocale } from '../../../lib/i18n/react';
import '@wix/design-system/styles.global.css';

export type { Setting } from './panel-fields';

type PanelProps = { component: ComponentId } | { widgetTitle: MessageKey; sections: Setting[] };

/** Dropdown options for a number field, in px. Keeps a saved in-range value that falls between steps. */
function numberOptions({ min = 0, max = 100, step = 1 }: Setting, current: number) {
  const values = new Set<number>();
  for (let value = min; value <= max; value += step) values.add(value);
  if (Number.isFinite(current) && current >= min && current <= max) values.add(current);
  return [...values].sort((a, b) => a - b).map((value) => ({ id: String(value), value: `${value}px` }));
}

const Panel: FC<PanelProps> = (props) => {
  const component = 'component' in props ? props.component : undefined;
  const { widgetTitle, sections }: { widgetTitle: MessageKey; sections: Setting[] } =
    'component' in props ? widgetPanels[props.component] : props;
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

  function applyProposal(changes: WidgetChanges) {
    const pending = writeQueue.current.then(async () => {
      for (const { field, value } of changes) {
        await widget.setProp(field.key, value);
        const confirmed = await widget.getProp(field.key);
        if ((confirmed ?? '') !== value) throw new Error(`Unconfirmed change to ${field.key}`);
        setValues(current => ({ ...current, [field.key]: value }));
      }
    });
    // Keep the queue usable after a rejected write. The review UI reports the failure.
    writeQueue.current = pending.catch(() => {});
    return pending;
  }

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
        <Accordion multiple skin="light" size="small" hideShadow items={[
          ...(component ? [{
            title: t('panel.aria.title'),
            children: <AriaProposal component={component} apply={applyProposal} />,
          }] : []),
          ...groups.map((group, index) => ({
            title: group.title,
            initiallyOpen: index === 0,
            children: <Box direction="vertical" gap="SP4">
              {group.items.map((setting) => <Box key={setting.key} direction="vertical">{renderField(setting)}</Box>)}
            </Box>,
          })),
        ]} />
      </SidePanel.Content>
    </SidePanel>
  </WixDesignSystemProvider>;
};

export default Panel;
