import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { editorPanels } = await vite.ssrLoadModule('/src/extensions/backend/service-plugins/marketplace-ai/editor-panels.ts');
  const { parseWidgetProposal } = await vite.ssrLoadModule('/src/extensions/site/widgets/panel-changes.ts');
  const { components } = editorPanels({});
  assert.equal(components.length, 5);

  for (const { id: component } of components) {
    const { defaultProps } = await vite.ssrLoadModule(`/src/extensions/site/components/${component}-react/${component}-react.props.ts`);
    const react = editorPanels({ component, target: 'react' });
    const widget = editorPanels({ component, target: 'widget' });
    for (const { controls } of [react, widget]) {
      assert.equal(new Set(controls.map(field => field.key)).size, controls.length);
      assert(controls.every(field => field.label && field.label !== 'undefined' && field.panel));
    }
    assert.deepEqual(Object.fromEntries(react.controls.filter(field => field.panel === 'Settings')
      .map(field => [field.key, field.defaultValue])), defaultProps, `Regenerate the ${component} manifest`);
    assert.equal(react.controls.filter(field => field.panel === 'Design').length, 16);
    const changes = Object.fromEntries(widget.controls.map(field => [field.key, field.defaultValue]));
    const { widgetJson } = editorPanels({ target: 'widget', component, changes });
    assert.equal(parseWidgetProposal(component, widgetJson).length, widget.controls.length);
    console.log(component, react.controls.length, 'React controls,', widget.controls.length, 'widget controls');
  }

  const component = 'marketplace';
  const changes = { 'editor-show-filters': false, 'editor-font-title': '600 18px Arial', 'editor-accent': '#641522', 'editor-padding': 12 };
  const { widgetJson } = editorPanels({ target: 'widget', component, changes });
  assert.deepEqual(parseWidgetProposal(component, widgetJson).map(change => change.value), ['false', '600 18px Arial', '#641522', '12']);
  assert.throws(() => parseWidgetProposal('seller-profile', widgetJson));
  assert.throws(() => editorPanels({ component: 'constructor' }));
  assert.throws(() => editorPanels({ component, target: 'unknown' }));
  assert.throws(() => editorPanels({ component, changes }));
  assert.equal(editorPanels({ component, changes: { showFilters: false } }).widgetJson, undefined);
  for (const invalid of [
    null, [], {}, { 'editor-show-filters': 'false' }, { 'editor-padding': 50 }, { 'editor-gap': 5 },
    { 'editor-accent': 'url(bad)' }, { 'editor-font-title': 'Arial' }, { 'editor-copy-heading': '<b>Hi</b>' },
    { 'editor-show-filters': true, 'editor-show-payouts': false }, JSON.parse('{"__proto__":true}'),
  ]) {
    assert.throws(() => editorPanels({ component, target: 'widget', changes: invalid }));
    assert.throws(() => parseWidgetProposal(component, JSON.stringify({ component, changes: invalid })));
  }
  console.log('Panel schemas, defaults, proposals and invalid inputs passed.');
} finally {
  await vite.close();
}
