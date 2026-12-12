import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

/** React Router numbers its history entries, which shows how far the browser moved. */
function getHistoryIndex(): number | null {
  const state: unknown = window.history.state;
  return typeof state === 'object' && state !== null && 'idx' in state && typeof state.idx === 'number'
    ? state.idx
    : null;
}

/** The address of a plain click on a link that would leave this page inside the app. */
function getLeavingPath(event: MouseEvent): string | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = event.target instanceof Element ? event.target.closest('a') : null;
  if (!link?.href || link.hasAttribute('download')) return null;
  if (link.target && link.target !== '_self') return null;
  const url = new URL(link.href);
  // Other sites unload the page, so the browser's own warning covers them.
  if (url.origin !== window.location.origin) return null;
  // Links to this same page, such as "Skip to content".
  if (url.pathname === window.location.pathname) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Asks before leaving a page with unsaved changes by closing or reloading it, clicking a link,
 * or using the browser's back and forward buttons. Calling `navigate` in code is not stopped.
 *
 * React Router's own `useBlocker` needs a data router, and this app uses BrowserRouter.
 */
export function useLeaveWarning(hasUnsavedChanges: boolean) {
  const navigate = useNavigate();
  const isLeavingRef = useRef(false);
  const [leave, setLeave] = useState<(() => void) | null>(null);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const pagePath = window.location.pathname;
    const pageIndex = getHistoryIndex();

    const handleUnload = (event: BeforeUnloadEvent) => event.preventDefault();

    const handleClick = (event: MouseEvent) => {
      const path = getLeavingPath(event);
      if (path === null) return;
      // React Router ignores clicks that are already handled.
      event.preventDefault();
      setLeave(() => () => void navigate(path));
    };

    const handlePopState = (event: PopStateEvent) => {
      if (isLeavingRef.current || window.location.pathname === pagePath) return;
      // This runs before React Router's listener, so the page stays. Then put the address back.
      event.stopImmediatePropagation();
      const index = getHistoryIndex();
      const distance = (index === null || pageIndex === null ? 0 : index - pageIndex) || -1;
      window.history.go(-distance);
      setLeave(() => () => {
        isLeavingRef.current = true;
        window.history.go(distance);
      });
    };

    window.addEventListener('beforeunload', handleUnload);
    document.addEventListener('click', handleClick, { capture: true });
    window.addEventListener('popstate', handlePopState, { capture: true });
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
      document.removeEventListener('click', handleClick, { capture: true });
      window.removeEventListener('popstate', handlePopState, { capture: true });
    };
  }, [hasUnsavedChanges, navigate]);

  const stay = useCallback(() => setLeave(null), []);

  return {
    isAsking: leave !== null,
    stay,
    leave: () => {
      setLeave(null);
      leave?.();
    },
  };
}
