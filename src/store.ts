import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Tool } from './pdf/model';

type Preferences = {
  tool: Tool;
  language: 'th' | 'en';
  theme: 'light' | 'dark';
  select: (tool: Tool) => void;
  toggleLanguage: () => void;
  toggleTheme: () => void;
};

export const useStudio = create<Preferences>()(persist((set) => ({
  tool: 'merge',
  language: 'th',
  theme: 'light',
  select: (tool) => set({ tool }),
  toggleLanguage: () => set(({ language }) => ({ language: language === 'th' ? 'en' : 'th' })),
  toggleTheme: () => set(({ theme }) => ({ theme: theme === 'light' ? 'dark' : 'light' })),
}), {
  name: 'pdf-studio-preferences',
  partialize: ({ language, theme }) => ({ language, theme }),
}));
