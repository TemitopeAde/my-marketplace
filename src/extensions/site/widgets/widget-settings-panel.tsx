import React, { type FC, useCallback, useEffect, useRef, useState } from 'react';
import { widget } from '@wix/editor';
import { Checkbox, FormField, Input, SidePanel, WixDesignSystemProvider } from '@wix/design-system';
import '@wix/design-system/styles.global.css';

type Setting = { key: string; label: string; fallback: string; type?: 'color' | 'number' | 'toggle' };
const appearance: Setting[] = [
  { key: 'editor-accent', label: 'Accent color', fallback: '#0f766e', type: 'color' },
  { key: 'editor-accent-hover', label: 'Accent hover color', fallback: '#115e59', type: 'color' },
  { key: 'editor-accent-soft', label: 'Accent tint', fallback: '#ccfbf1', type: 'color' },
  { key: 'editor-text', label: 'Text color', fallback: '#111827', type: 'color' },
  { key: 'editor-muted', label: 'Secondary text color', fallback: '#6b7280', type: 'color' },
  { key: 'editor-page', label: 'Widget background', fallback: '#f5f6f7', type: 'color' },
  { key: 'editor-surface', label: 'Card and field background', fallback: '#ffffff', type: 'color' },
  { key: 'editor-border', label: 'Border color', fallback: '#e5e7eb', type: 'color' },
  { key: 'editor-radius', label: 'Corner radius (px)', fallback: '10', type: 'number' },
  { key: 'editor-font-size', label: 'Text size (px)', fallback: '15', type: 'number' },
  { key: 'editor-padding', label: 'Widget padding (px)', fallback: '20', type: 'number' },
  { key: 'editor-gap', label: 'Element spacing (px)', fallback: '16', type: 'number' },
  { key: 'editor-font-family', label: 'Font family', fallback: '-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif' },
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

  return <WixDesignSystemProvider>
    <SidePanel width="320" height="100vh">
      <SidePanel.Content noPadding stretchVertically>
        <SidePanel.Field><h3 style={{ margin: '16px 16px 4px' }}>{widgetTitle} appearance</h3></SidePanel.Field>
        {settings.map((setting) => <SidePanel.Field key={setting.key}>
          {setting.type === 'toggle' ? <Checkbox checked={(values[setting.key] ?? setting.fallback) !== 'false'} onChange={(event) => update(setting.key, String(event.currentTarget.checked))}>{setting.label}</Checkbox> :
            <FormField label={setting.label}>
              <Input type={setting.type ?? 'text'} value={values[setting.key] ?? setting.fallback}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => update(setting.key, event.target.value)} />
            </FormField>}
        </SidePanel.Field>)}
      </SidePanel.Content>
    </SidePanel>
  </WixDesignSystemProvider>;
};

export default Panel;
