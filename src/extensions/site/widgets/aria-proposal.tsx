import { useState } from 'react';
import { Box, Button, FormField, InputArea, Text } from '@wix/design-system';
import { t } from '../../../lib/i18n';
import { maxProposalLength, parseWidgetProposal } from './panel-changes';
import type { ComponentId } from './panel-fields';

export type WidgetChanges = ReturnType<typeof parseWidgetProposal>;

type Props = {
  component: ComponentId;
  apply: (changes: WidgetChanges) => Promise<void>;
};

export function AriaProposal({ component, apply }: Props) {
  const [source, setSource] = useState('');
  const [status, setStatus] = useState<'ready' | 'saving' | 'saved' | 'failed'>('ready');
  const saving = status === 'saving';
  let changes: WidgetChanges = [];
  try {
    if (source.trim()) changes = parseWidgetProposal(component, source);
  } catch {
    // Never offer to apply a partial or unrecognized proposal.
  }
  const invalid = !!source.trim() && !changes.length;

  async function save() {
    if (!changes.length || saving) return;
    setStatus('saving');
    try {
      await apply(changes);
      setSource('');
      setStatus('saved');
    } catch (error) {
      console.error('Could not confirm all widget changes', error);
      setStatus('failed');
    }
  }

  return <Box direction="vertical" gap="SP2">
    <FormField label={t('panel.aria.paste')} status={invalid ? 'error' : undefined}
      statusMessage={invalid ? t('panel.aria.invalid') : undefined}>
      <InputArea rows={3} value={source} maxLength={maxProposalLength} disabled={saving}
        onChange={event => { setSource(event.target.value); setStatus('ready'); }} />
    </FormField>
    {changes.map(({ field, value }) => <Box key={field.key} direction="vertical">
      <Text size="small" secondary>{t(field.label)}</Text>
      <Text size="small" overflowWrap="anywhere">{field.type === 'toggle'
        ? t(value === 'true' ? 'panel.aria.show' : 'panel.aria.hide')
        : field.type === 'number' ? value + 'px' : value || t('panel.reset')}</Text>
    </Box>)}
    <div role="status">
      {status === 'saved' && <Text size="small">{t('common.saved')}</Text>}
      {status === 'failed' && <Text size="small" skin="error">{t('panel.aria.failed')}</Text>}
    </div>
    {!!changes.length && <Button size="small" disabled={saving} onClick={save}>{t('panel.aria.apply')}</Button>}
  </Box>;
}
