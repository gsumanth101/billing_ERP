import { useEffect } from 'react';

export type ShortcutAction =
  | 'new-record'
  | 'save'
  | 'print'
  | 'search'
  | 'product-search'
  | 'customer-search'
  | 'complete-invoice'
  | 'escape';

const EVENT_NAME = 'mobileshop:shortcut';

export function dispatchShortcutAction(action: ShortcutAction): void {
  window.dispatchEvent(new CustomEvent<{ action: ShortcutAction }>(EVENT_NAME, { detail: { action } }));
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

export function useShortcutListener(
  handlers: Partial<Record<ShortcutAction, () => void>>,
  deps: React.DependencyList = []
): void {
  useEffect(() => {
    const onShortcut = (ev: Event) => {
      const custom = ev as CustomEvent<{ action: ShortcutAction }>;
      const handler = handlers[custom.detail?.action];
      if (handler) handler();
    };
    window.addEventListener(EVENT_NAME, onShortcut);
    return () => window.removeEventListener(EVENT_NAME, onShortcut);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
