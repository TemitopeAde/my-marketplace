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
    "accentColor": {
      "displayName": "Accent Color",
      "dataType": "text",
      "text": {}
    },
    "accentHoverColor": {
      "displayName": "Accent Hover Color",
      "dataType": "text",
      "text": {}
    },
    "accentTintColor": {
      "displayName": "Accent Tint Color",
      "dataType": "text",
      "text": {}
    },
    "textColor": {
      "displayName": "Text Color",
      "dataType": "text",
      "text": {}
    },
    "mutedColor": {
      "displayName": "Muted Color",
      "dataType": "text",
      "text": {}
    },
    "backgroundColor": {
      "displayName": "Background Color",
      "dataType": "text",
      "text": {}
    },
    "surfaceColor": {
      "displayName": "Surface Color",
      "dataType": "text",
      "text": {}
    },
    "borderColor": {
      "displayName": "Border Color",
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
    },
    "fontFamily": {
      "displayName": "Font Family",
      "dataType": "text",
      "text": {}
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
      "defaultValue": "20px"
    },
    "paddingBottom": {
      "defaultValue": "20px"
    },
    "paddingInlineStart": {
      "defaultValue": "20px"
    },
    "paddingInlineEnd": {
      "defaultValue": "20px"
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
    "mp-accent": {
      "displayName": "Mp Accent",
      "defaultValue": "#0f766e",
      "cssPropertyType": "color"
    },
    "mp-accent-hover": {
      "displayName": "Mp Accent Hover",
      "defaultValue": "#115e59",
      "cssPropertyType": "color"
    },
    "mp-accent-soft": {
      "displayName": "Mp Accent Soft",
      "defaultValue": "#ccfbf1",
      "cssPropertyType": "color"
    },
    "mp-text": {
      "displayName": "Mp Text",
      "defaultValue": "#111827",
      "cssPropertyType": "color"
    },
    "mp-muted": {
      "displayName": "Mp Muted",
      "defaultValue": "#6b7280",
      "cssPropertyType": "color"
    },
    "mp-border": {
      "displayName": "Mp Border",
      "defaultValue": "#e5e7eb",
      "cssPropertyType": "color"
    },
    "mp-surface": {
      "displayName": "Mp Surface",
      "defaultValue": "#ffffff",
      "cssPropertyType": "background"
    },
    "mp-page": {
      "displayName": "Mp Page",
      "defaultValue": "#f5f6f7",
      "cssPropertyType": "background"
    },
    "mp-danger": {
      "displayName": "Mp Danger",
      "defaultValue": "#b42318",
      "cssPropertyType": "color"
    },
    "mp-warning": {
      "displayName": "Mp Warning",
      "defaultValue": "#b54708",
      "cssPropertyType": "color"
    },
    "mp-warning-soft": {
      "displayName": "Mp Warning Soft",
      "defaultValue": "#fef0c7",
      "cssPropertyType": "background"
    },
    "mp-radius": {
      "displayName": "Mp Radius",
      "defaultValue": "10px",
      "cssPropertyType": "borderRadius"
    }
  }
} as EditorElement;
