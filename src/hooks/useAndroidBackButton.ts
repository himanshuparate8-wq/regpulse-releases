import { useEffect, useRef } from 'react';

interface CapacitorAppPlugin {
  addListener: (
    eventName: 'backButton',
    listenerFunc: (data: { canGoBack?: boolean }) => void,
  ) => Promise<{ remove: () => Promise<void> | void }> | { remove: () => Promise<void> | void };
  exitApp?: () => Promise<void> | void;
}

interface CapacitorGlobal {
  Plugins?: {
    App?: CapacitorAppPlugin;
  };
}

/**
 * Coordinates Android hardware/gesture Back (via Capacitor App plugin if present)
 * and browser/WebView popstate history so overlays close cleanly before exiting.
 *
 * `onBack` must return `true` if it consumed the back press (e.g. closed a modal,
 * drawer, detail panel, or returned to the Overview tab), or `false` to allow exit.
 */
export function useAndroidBackButton(hasOverlayOrSecondaryRoute: boolean, onBack: () => boolean) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const pushedRef = useRef(false);
  const ignoringPopRef = useRef(false);

  // Keep a single sentinel history entry while any overlay or secondary tab is active
  // so browser/WebView Back triggers popstate instead of leaving the SPA.
  useEffect(() => {
    if (hasOverlayOrSecondaryRoute && !pushedRef.current) {
      try {
        window.history.pushState({ regpulseNav: true }, '');
        pushedRef.current = true;
      } catch {
        // Ignore history restrictions in sandboxed iframes
      }
    } else if (!hasOverlayOrSecondaryRoute && pushedRef.current) {
      pushedRef.current = false;
      ignoringPopRef.current = true;
      try {
        window.history.back();
      } catch {
        ignoringPopRef.current = false;
      }
    }
  }, [hasOverlayOrSecondaryRoute]);

  useEffect(() => {
    const onPopState = () => {
      if (ignoringPopRef.current) {
        ignoringPopRef.current = false;
        return;
      }
      pushedRef.current = false;
      const handled = onBackRef.current();
      if (handled) {
        // If overlays or secondary tabs remain open after handling one step,
        // the effect above will push the next sentinel entry automatically.
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Optional Capacitor App plugin bridge (zero npm dependency; active inside Capacitor Android)
  useEffect(() => {
    const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
    const appPlugin = cap?.Plugins?.App;
    if (!appPlugin?.addListener) return;

    let removed = false;
    let handle: { remove: () => Promise<void> | void } | null = null;

    const register = async () => {
      try {
        const result = await appPlugin.addListener('backButton', () => {
          const handled = onBackRef.current();
          if (!handled && appPlugin.exitApp) {
            void appPlugin.exitApp();
          }
        });
        if (removed) {
          void result?.remove?.();
        } else {
          handle = result ?? null;
        }
      } catch {
        // Ignore if native plugin bridge is unavailable
      }
    };

    void register();

    return () => {
      removed = true;
      if (handle?.remove) {
        void handle.remove();
      }
    };
  }, []);
}
