import {
  createContext,
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

export type ColorMode = 'light' | 'dark';
export type ColorModePreference = ColorMode | 'system';

export interface ColorModeContextType {
  /** The mode on screen now. */
  colorMode: ColorMode;
  /** What the user chose. `system` follows the device. */
  preference: ColorModePreference;
  setPreference: (preference: ColorModePreference) => void;
}

const STORAGE_KEY = 'feedbackhub-color-mode';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export const ColorModeContext = createContext<ColorModeContextType | undefined>(undefined);

function readPreference(): ColorModePreference {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

function subscribeToSystemMode(onChange: () => void): () => void {
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export function ColorModeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState(readPreference);
  const systemIsDark = useSyncExternalStore(
    subscribeToSystemMode,
    () => window.matchMedia(DARK_QUERY).matches,
  );
  const systemMode: ColorMode = systemIsDark ? 'dark' : 'light';
  const colorMode = preference === 'system' ? systemMode : preference;

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(colorMode);
  }, [colorMode]);

  const setPreference = useCallback((next: ColorModePreference) => {
    localStorage.setItem(STORAGE_KEY, next);
    setPreferenceState(next);
  }, []);

  const value = useMemo(
    () => ({ colorMode, preference, setPreference }),
    [colorMode, preference, setPreference],
  );

  return <ColorModeContext.Provider value={value}>{children}</ColorModeContext.Provider>;
}
