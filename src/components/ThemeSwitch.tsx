import {Droplets, Sun} from 'lucide-react';
import type {AppTheme} from '../hooks/useTheme.ts';

interface ThemeSwitchProps {
  theme: AppTheme;
  onChange: (theme: AppTheme) => void;
}

export function ThemeSwitch({theme, onChange}: ThemeSwitchProps) {
  return (
    <div
      role="group"
      aria-label="Mavzu tanlash"
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-[#1a436e] dark:bg-[#06182c]"
    >
      <button
        type="button"
        onClick={() => onChange('light')}
        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          theme === 'light'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900 dark:text-sky-200/75 dark:hover:text-white'
        }`}
      >
        <Sun className="h-3.5 w-3.5" />
        <span>Oq</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('dark')}
        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          theme === 'dark'
            ? 'bg-sky-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900 dark:text-sky-200/75 dark:hover:text-white'
        }`}
      >
        <Droplets className="h-3.5 w-3.5" />
        <span>To‘q ko‘k</span>
      </button>
    </div>
  );
}
