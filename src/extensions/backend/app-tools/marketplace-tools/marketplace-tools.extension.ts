import { extensions } from '@wix/astro/builders'

export default extensions.appTools({
  id: '99dbe815-94c3-4690-a244-72eacbdc73e0',
  name: 'marketplace-tools',
  tools: [
    {
      methodName: 'marketplace-guide',
      displayName: 'Marketplace capabilities',
      description: 'Explains the marketplace app features and workflows to Wix AI. Use when a site owner asks what this app can do, how to manage listings, sellers, orders, payments, promotions, or settings, or where a feature is configured. Returns the feature map and relevant dashboard sections or site widgets.',
      activated: true,
      requestSchema: {
        type: 'object',
        properties: {
          topic: { type: 'string', description: 'Optional feature or workflow to explain.' }
        },
        required: []
      },
      responseSchema: {
        type: 'object',
        properties: {
          features: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, description: { type: 'string' }, location: { type: 'string' } } } }
        }
      }
    },
    {
      methodName: 'marketplace-editor-panels',
      displayName: 'Marketplace editor settings',
      description: 'Use for marketplace component or widget settings, text, colors, fonts, spacing, cards, visibility and design recommendations. Omit component to list components, then look up controls and defaults for the chosen component and target. To propose edits, send changes using the returned keys. For custom widgets show the exact widgetJson for review in Settings. For React give manual panel steps. Never claim to read live values or apply changes.',
      activated: true,
      requestSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          component: { type: 'string', enum: ['marketplace', 'listing-detail', 'add-listing', 'marketplace-account', 'seller-profile'] },
          target: { type: 'string', enum: ['react', 'widget'], description: 'Defaults to react for native editor components. Use widget for custom element widgets.' },
          changes: {
            type: 'object',
            description: 'Optional map of exact control keys to proposed values. Use the types and limits returned by lookup.',
            additionalProperties: { type: ['string', 'boolean', 'integer'] },
          },
        },
      },
      responseSchema: {
        type: 'object',
        properties: {
          components: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } } } },
          component: { type: 'string' },
          target: { type: 'string' },
          instructions: { type: 'string' },
          controls: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                key: { type: 'string' }, label: { type: 'string' }, panel: { type: 'string' }, type: { type: 'string' },
                defaultValue: { type: ['string', 'boolean', 'integer'] }, hint: { type: 'string' },
                min: { type: 'integer' }, max: { type: 'integer' }, step: { type: 'integer' },
                suggestedValue: { type: 'string' },
              },
            },
          },
          widgetJson: { type: 'string' },
          error: { type: 'string' },
        },
      },
    },
  ],
});
