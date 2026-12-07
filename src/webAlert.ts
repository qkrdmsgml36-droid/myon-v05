import { Alert, Platform } from 'react-native';

type AlertButton = { text?: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };

/**
 * react-native-web ships an `Alert` whose `alert()` does nothing, so every
 * confirmation, success message and error in the app would silently disappear
 * in the browser build (deleting a record, saving a look, export failures…).
 *
 * This maps Alert onto the browser's own dialogs: a sheet with a cancel button
 * becomes `window.confirm` (OK runs the destructive/default button), a plain
 * message becomes `window.alert` and then runs the single button.
 * Install once, from the root layout, before the app renders.
 */
export function installWebAlert(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const target = Alert as unknown as { alert: (...args: unknown[]) => void; __myonWebAlert?: boolean };
  if (target.__myonWebAlert) return;

  target.alert = (title?: unknown, message?: unknown, buttons?: unknown) => {
    const text = [title, message]
      .filter((part) => typeof part === 'string' && part.length > 0)
      .join('\n\n');
    const list = (Array.isArray(buttons) ? buttons : []) as AlertButton[];
    if (!list.length) {
      window.alert(text);
      return;
    }
    const cancel = list.find((b) => b.style === 'cancel');
    const action = list.find((b) => b.style !== 'cancel') ?? list[list.length - 1];
    if (cancel && list.length > 1) {
      if (window.confirm(text)) action.onPress?.();
      return;
    }
    window.alert(text);
    action.onPress?.();
  };
  target.__myonWebAlert = true;
}
