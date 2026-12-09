import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="panel.widget.addListing" sections={[
    { key: 'editor-copy-heading', label: 'panel.copy.formHeading', fallback: '', defaultText: 'sell.heading', info: 'panel.copy.formHeadingInfo' },
    { key: 'editor-copy-submit', label: 'panel.copy.submit', fallback: '', defaultText: 'sell.publish', info: 'panel.copy.submitInfo' },
    { key: 'editor-copy-cancel', label: 'panel.copy.cancel', fallback: '', defaultText: 'common.cancel', info: 'panel.copy.cancelInfo' },
  ]} />;
}
