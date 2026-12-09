import React, { type FC, useCallback, useEffect, useRef, useState } from 'react';
import { inputs, widget } from '@wix/editor';
import { Box, Button, Checkbox, FillPreview, FormField, Input, SidePanel, Text, WixDesignSystemProvider } from '@wix/design-system';
import { describeEditorFont, parseEditorFont } from '../../../lib/widget-editor-settings';
import '@wix/design-system/styles.global.css';

type Setting = { key: string; label: string; fallback: string; type?: 'color' | 'font' | 'number' | 'toggle' };
const appearance: Setting[] = [
  { key: 'editor-accent', label: 'Accent color', fallback: '#4f46e5', type: 'color' },
  { key: 'editor-accent-hover', label: 'Accent hover color', fallback: '#4338ca', type: 'color' },
  { key: 'editor-accent-soft', label: 'Accent tint', fallback: '#eef2ff', type: 'color' },
  { key: 'editor-text', label: 'Text color', fallback: '#0f172a', type: 'color' },
  { key: 'editor-muted', label: 'Secondary text color', fallback: '#64748b', type: 'color' },
  { key: 'editor-page', label: 'Widget background', fallback: '#f8fafc', type: 'color' },
  { key: 'editor-surface', label: 'Card and field background', fallback: '#ffffff', type: 'color' },
  { key: 'editor-border', label: 'Border color', fallback: '#e2e8f0', type: 'color' },
  { key: 'editor-radius', label: 'Corner radius (px)', fallback: '14', type: 'number' },
  { key: 'editor-font-size', label: 'Text size (px)', fallback: '15', type: 'number' },
  { key: 'editor-padding', label: 'Widget padding (px)', fallback: '24', type: 'number' },
  { key: 'editor-gap', label: 'Element spacing (px)', fallback: '16', type: 'number' },
  { key: 'editor-font-family', label: 'Font family', fallback: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif' },
];

const Panel: FC<{ widgetTitle: string; sections?: Setting[] }> = ({ widgetTitle, sections = [] }) => {
  const [values, setValues] = useState<Record<string, string>>({});
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const settings = [...appearance, ...sections];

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
        return <Checkbox checked={value !== 'false'} onChange={(event) => update(setting.key, String(event.currentTarget.checked))}>{setting.label}</Checkbox>;
      case 'color':
        return <FormField label={setting.label} labelPlacement="left" stretchContent={false}>
          <FillPreview fill={value} aria-label={`Change ${setting.label.toLowerCase()}`}
            onClick={() => void inputs.selectColor(value, { onChange: (next) => { if (next) update(setting.key, next); } })} />
        </FormField>;
      case 'font': {
        const font = parseEditorFont(value);
        return <FormField label={setting.label}>
          <Box direction="vertical" gap="SP1">
            <Text size="small" secondary ellipsis>{describeEditorFont(font) || 'Theme default'}</Text>
            <Box gap="SP2">
              <Button size="small" priority="secondary" onClick={() => void inputs.selectFont(font ?? undefined, {
                onChange: (next) => update(setting.key, JSON.stringify({ font: next.font, textDecoration: next.textDecoration || '' })),
              })}>Change font</Button>
              {font && <Button size="small" skin="light" onClick={() => update(setting.key, '')}>Reset</Button>}
            </Box>
          </Box>
        </FormField>;
      }
      default:
        return <FormField label={setting.label}>
          <Input type={setting.type === 'number' ? 'number' : 'text'} value={value}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => update(setting.key, event.target.value)} />
        </FormField>;
    }
  };

  return <WixDesignSystemProvider>
    <SidePanel width="320" height="100vh">
      <SidePanel.Content noPadding stretchVertically>
        <SidePanel.Field><h3 style={{ margin: '16px 16px 4px' }}>{widgetTitle} appearance</h3></SidePanel.Field>
        {settings.map((setting) => <SidePanel.Field key={setting.key}>{renderField(setting)}</SidePanel.Field>)}
      </SidePanel.Content>
    </SidePanel>
  </WixDesignSystemProvider>;
};

export default Panel;
