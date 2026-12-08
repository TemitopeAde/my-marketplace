import React, { useEffect, useRef } from 'react';

type RuntimeWidgetProps = {
  tagName: string;
  loadWidget: () => Promise<{ default: CustomElementConstructor }>;
  attributes: Record<string, string | number | undefined>;
};

/** Mounts the matching legacy site widget inside a React ERC, preserving its visitor features. */
export default function WidgetRuntime({ tagName, loadWidget, attributes }: RuntimeWidgetProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const serializedAttributes = JSON.stringify(attributes);

  useEffect(() => {
    let active = true;
    let element: HTMLElement | null = null;
    void loadWidget().then(({ default: constructor }) => {
      if (!customElements.get(tagName)) {
        const RuntimeElement = class extends constructor {};
        customElements.define(tagName, RuntimeElement);
      }
      if (!active || !mountRef.current) return;
      element = document.createElement(tagName);
      const values = JSON.parse(serializedAttributes) as Record<string, string | number | undefined>;
      Object.entries(values).forEach(([name, value]) => {
        if (value !== undefined && value !== '') element?.setAttribute(name, String(value));
      });
      mountRef.current.replaceChildren(element);
    }).catch((error: unknown) => console.error(`Unable to load ${tagName}:`, error));

    return () => {
      active = false;
      element?.remove();
      mountRef.current?.replaceChildren();
    };
  }, [tagName, loadWidget, serializedAttributes]);

  return <div ref={mountRef} style={{ display: 'block', width: '100%', minWidth: 0 }} />;
}
