import Panel, { type Setting } from '../../widgets/widget-settings-panel';
import { TEXT_SETTINGS, TOGGLE_SETTINGS } from './settings';

/** Button texts and what the plugin shows, plus the colors and fonts the marketplace widgets share. */
const SETTINGS: Setting[] = [
  { key: TEXT_SETTINGS.checkout, label: 'panel.copy.checkout', fallback: '', defaultText: 'sideCart.checkout', info: 'panel.copy.checkoutInfo' },
  { key: TEXT_SETTINGS.viewCart, label: 'panel.copy.viewCart', fallback: '', defaultText: 'cart.viewCart', info: 'panel.copy.viewCartInfo' },
  // Without a count, the default shows its {count} placeholder: the syntax owners can copy.
  { key: TEXT_SETTINGS.itemCount, label: 'panel.copy.itemCount', fallback: '', defaultText: 'sideCart.items', info: 'panel.copy.itemCountInfo' },
  ...([
    ['itemCount', 'panel.show.itemCount', 'panel.show.itemCountInfo'],
    ['total', 'panel.show.total', 'panel.show.totalInfo'],
    ['viewCart', 'panel.show.viewCart', 'panel.show.viewCartInfo'],
    ['unavailable', 'panel.show.unavailable', 'panel.show.unavailableInfo'],
    ['testMode', 'panel.show.testMode', 'panel.show.testModeInfo'],
  ] as const).map(([name, label, info]): Setting => ({
    key: TOGGLE_SETTINGS[name].attribute, label, info, type: 'toggle', fallback: String(TOGGLE_SETTINGS[name].default),
  })),
];

export default function PluginPanel() {
  return <Panel widgetTitle="panel.widget.sideCartCheckout" sections={SETTINGS} />;
}
