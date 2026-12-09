/**
 * THIS FILE IS AUTO-GENERATED — DO NOT EDIT.
 * It contains the `editorElement` portion of the manifest, automatically derived from your component's
 * source code, prop types, and CSS rules.
 * Update your source code and run `npx wix build && npx wix generate manifest` to regenerate it.
 * If you need to override specific manifest values (sizing, layout, etc.),
 * you can do so in marketplace-react.extension.ts.
 */

import type { EditorElement } from '@wix/react-component-schema';

export const editorElement = {
  "selector": ".marketplace-react",
  "displayName": "Marketplace React",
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
    "heading": {
      "displayName": "Heading",
      "dataType": "text",
      "text": {}
    },
    "searchPlaceholder": {
      "displayName": "Search Placeholder",
      "dataType": "text",
      "text": {}
    },
    "createButton": {
      "displayName": "Create Button",
      "dataType": "text",
      "text": {}
    },
    "inboxButton": {
      "displayName": "Inbox Button",
      "dataType": "text",
      "text": {}
    },
    "accountButton": {
      "displayName": "Account Button",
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
    "background": {
      "defaultValue": "var(--mp-page)"
    },
    "borderTop": {},
    "borderBottom": {},
    "borderInlineStart": {},
    "borderInlineEnd": {},
    "paddingTop": {
      "defaultValue": "14px"
    },
    "paddingBottom": {
      "defaultValue": "14px"
    },
    "paddingInlineStart": {
      "defaultValue": "14px"
    },
    "paddingInlineEnd": {
      "defaultValue": "14px"
    },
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
    "mp-radius-sm": {
      "displayName": "Mp Radius Sm",
      "defaultValue": "calc(var(--mp-radius)*.65)",
      "cssPropertyType": "borderRadius"
    },
    "mp-shadow-sm": {
      "displayName": "Mp Shadow Sm",
      "defaultValue": "0 1px 2px rgb(15 23 42/6%)",
      "cssPropertyType": "boxShadow"
    },
    "mp-shadow": {
      "displayName": "Mp Shadow",
      "defaultValue": "0 1px 3px rgb(15 23 42/6%),0 4px 12px -2px rgb(15 23 42/6%)",
      "cssPropertyType": "boxShadow"
    },
    "mp-shadow-lg": {
      "displayName": "Mp Shadow Lg",
      "defaultValue": "0 12px 32px -8px rgb(15 23 42/18%),0 4px 8px -4px rgb(15 23 42/6%)",
      "cssPropertyType": "boxShadow"
    },
    "mp-ring": {
      "displayName": "Mp Ring",
      "defaultValue": "0 0 0 4px color-mix(in srgb,var(--mp-accent) 18%,transparent)",
      "cssPropertyType": "boxShadow"
    },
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
      "defaultValue": "#f8fafc",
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
    },
    "mp-text": {
      "displayName": "Mp Text",
      "defaultValue": "#0f172a",
      "cssPropertyType": "color"
    },
    "mp-page": {
      "displayName": "Mp Page",
      "defaultValue": "#f8fafc",
      "cssPropertyType": "background"
    }
  }
} as EditorElement;
