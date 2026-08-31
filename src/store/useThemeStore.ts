import { create } from 'zustand';

export type ThemeMode = 'warm' | 'sepia' | 'dark';

interface ThemeState {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
}

const THEME_STORAGE_KEY = 'meimai_theme_v1';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'warm';
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
    if (saved === 'warm' || saved === 'sepia' || saved === 'dark') {
      return saved;
    }
  } catch {
    // fallback
  }
  return 'warm';
}

function applyThemeToDocument(theme: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark', 'theme-warm', 'theme-sepia');

  if (theme === 'dark') {
    root.classList.add('dark');
  } else if (theme === 'sepia') {
    root.classList.add('theme-sepia');
  } else {
    root.classList.add('theme-warm');
  }

  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (err) {
    console.error('Failed to save theme to localStorage:', err);
  }
}

export const useThemeStore = create<ThemeState>((set, get) => {
  const initialTheme = getInitialTheme();
  // Apply initially on store instantiation
  if (typeof window !== 'undefined') {
    applyThemeToDocument(initialTheme);
  }

  return {
    theme: initialTheme,
    setTheme: (theme: ThemeMode) => {
      applyThemeToDocument(theme);
      set({ theme });
    },
    toggleTheme: () => {
      const current = get().theme;
      const nextTheme: ThemeMode = current === 'warm' ? 'sepia' : current === 'sepia' ? 'dark' : 'warm';
      applyThemeToDocument(nextTheme);
      set({ theme: nextTheme });
    },
  };
});
