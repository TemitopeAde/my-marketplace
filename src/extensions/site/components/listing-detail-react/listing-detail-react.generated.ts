/**
 * THIS FILE IS AUTO-GENERATED — DO NOT EDIT.
 * It contains the `editorElement` portion of the manifest, automatically derived from your component's
 * source code, prop types, and CSS rules.
 * Update your source code and run `npx wix build && npx wix generate manifest` to regenerate it.
 * If you need to override specific manifest values (sizing, layout, etc.),
 * you can do so in listing-detail-react.extension.ts.
 */

import type { EditorElement } from '@wix/react-component-schema';

export const editorElement = {
  "selector": ".listing-detail-react",
  "displayName": "Listing Detail React",
  "data": {
    "direction": {
      "displayName": "Direction",
      "dataType": "direction"
    },
    "a11y": {
      "displayName": "Accessibility",
      "dataType": "a11y",
      "a11y": {
        "attributes": [
          "tabIndex",
          "ariaLevel",
          "ariaExpanded",
          "ariaDisabled",
          "ariaAtomic",
          "ariaHidden",
          "ariaBusy",
          "ariaAutocomplete",
          "ariaPressed",
          "ariaHaspopup",
          "ariaRelevant",
          "role",
          "ariaLive",
          "ariaCurrent",
          "ariaLabel",
          "ariaRoledescription",
          "ariaDescribedby",
          "ariaLabelledby",
          "ariaErrormessage",
          "ariaOwns",
          "ariaControls",
          "tag",
          "ariaMultiline",
          "ariaInvalid"
        ]
      }
    },
    "backButton": {
      "displayName": "Back Button",
      "dataType": "text",
      "text": {}
    },
    "contactButton": {
      "displayName": "Contact Button",
      "dataType": "text",
      "text": {}
    },
    "saveButton": {
      "displayName": "Save Button",
      "dataType": "text",
      "text": {}
    },
    "reportButton": {
      "displayName": "Report Button",
      "dataType": "text",
      "text": {}
    },
    "cornerRadius": {
      "displayName": "Corner Radius",
      "dataType": "number",
      "number": {}
    },
    "fontSize": {
      "displayName": "Font Size",
      "dataType": "number",
      "number": {}
    },
    "padding": {
      "displayName": "Padding",
      "dataType": "number",
      "number": {}
    },
    "gap": {
      "displayName": "Gap",
      "dataType": "number",
      "number": {}
    }
  },
  "elements": {},
  "cssProperties": {
    "background": {},
    "borderTop": {},
    "borderBottom": {},
    "borderInlineStart": {},
    "borderInlineEnd": {},
    "paddingTop": {},
    "paddingBottom": {},
    "paddingInlineStart": {},
    "paddingInlineEnd": {},
    "borderStartStartRadius": {},
    "borderStartEndRadius": {},
    "borderEndStartRadius": {},
    "borderEndEndRadius": {},
    "boxShadow": {},
    "display": {
      "display": {
        "displayValues": [
          "none",
          "block"
        ]
      }
    }
  },
  "cssCustomProperties": {
    "marketplace-accent": {
      "displayName": "Marketplace Accent",
      "defaultValue": "#4f46e5",
      "cssPropertyType": "color"
    },
    "marketplace-accent-hover": {
      "displayName": "Marketplace Accent Hover",
      "defaultValue": "#4338ca",
      "cssPropertyType": "color"
    },
    "marketplace-accent-tint": {
      "displayName": "Marketplace Accent Tint",
      "defaultValue": "#eef2ff",
      "cssPropertyType": "color"
    },
    "marketplace-text": {
      "displayName": "Marketplace Text",
      "defaultValue": "#0f172a",
      "cssPropertyType": "color"
    },
    "marketplace-muted": {
      "displayName": "Marketplace Muted",
      "defaultValue": "#64748b",
      "cssPropertyType": "color"
    },
    "marketplace-background": {
      "displayName": "Marketplace Background",
      "defaultValue": "transparent",
      "cssPropertyType": "color"
    },
    "marketplace-surface": {
      "displayName": "Marketplace Surface",
      "defaultValue": "#ffffff",
      "cssPropertyType": "color"
    },
    "marketplace-border": {
      "displayName": "Marketplace Border",
      "defaultValue": "#e2e8f0",
      "cssPropertyType": "color"
    },
    "marketplace-font": {
      "displayName": "Marketplace Font",
      "defaultValue": "ui-sans-serif,system-ui,-apple-system,\"Segoe UI\",Roboto,\"Helvetica Neue\",Arial,sans-serif",
      "cssPropertyType": "fontFamily"
    }
  }
} as EditorElement;
