import React from 'react';
import {
  BookOpen,
  Bug,
  Compass,
  FileCode2,
  History,
  Home,
  MessageSquareText,
  Moon,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { NavSection } from '../types.ts';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  completedCount: number;
  totalTopics: number;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'ask', label: 'Ask Python', icon: MessageSquareText },
  { id: 'debug', label: 'Debug Code', icon: Bug },
  { id: 'explain', label: 'Explain Code', icon: FileCode2 },
  { id: 'learn', label: 'Learn Python', icon: BookOpen },
  { id: 'explore', label: 'Explore Topics', icon: Compass },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function BrandLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="8" fill="#101B35" />
        <path
          d="M15.8 7C11.5 7 11.8 8.9 11.8 8.9V11.8H16.2V12.8H9.5C9.5 12.8 7 12.5 7 16.5C7 20.5 9.2 20.3 9.2 20.3H11.2V18.1C11.2 18.1 11.1 15.8 13.4 15.8H18.1C18.1 15.8 20.2 15.8 20.2 13.7V9.4C20.2 9.4 20.5 7 15.8 7ZM13.5 8.8C14 8.8 14.4 9.2 14.4 9.7C14.4 10.2 14 10.6 13.5 10.6C13 10.6 12.6 10.2 12.6 9.7C12.6 9.2 13 8.8 13.5 8.8Z"
          fill="#3776AB"
        />
        <path
          d="M16.2 25C20.5 25 20.2 23.1 20.2 23.1V20.2H15.8V19.2H22.5C22.5 19.2 25 19.5 25 15.5C25 11.5 22.8 11.7 22.8 11.7H20.8V13.9C20.8 13.9 20.9 16.2 18.6 16.2H13.9C13.9 16.2 11.8 16.2 11.8 18.3V22.6C11.8 22.6 11.5 25 16.2 25ZM18.5 23.2C18 23.2 17.6 22.8 17.6 22.3C17.6 21.8 18 21.4 18.5 21.4C19 21.4 19.4 21.8 19.4 22.3C19.4 22.8 19 23.2 18.5 23.2Z"
          fill="#FFD43B"
        />
      </svg>
      <span className="font-display font-bold tracking-tight text-[17px] text-[#101B35] dark:text-white whitespace-nowrap shrink-0">
        PYTHONMATE
      </span>
    </div>
  );
}

export function Sidebar({
  active,
  onSelect,
  theme,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
  completedCount,
  totalTopics,
}: SidebarProps) {
  const pct = totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;

  const content = (
    <div className="flex flex-col h-full bg-white dark:bg-[#101B35] border-r border-slate-200/80 dark:border-slate-800/80 w-[252px]">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-100 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => {
            onSelect('home');
            onCloseMobile();
          }}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3776AB] rounded-lg"
        >
          <BrandLogo />
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onSelect(id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3776AB] ${
                isActive
                  ? 'bg-[#101B35] text-white dark:bg-[#3776AB] dark:text-white'
                  : 'text-[#202938]/80 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-[#101B35] dark:hover:text-white'
              }`}
            >
              <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-[#FFD43B]' : 'text-[#3776AB] dark:text-sky-400'}`} />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Learning progress</span>
            <span className="font-mono tabular-nums text-[#202938] dark:text-slate-200 font-medium">
              {completedCount}/{totalTopics}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#3776AB] to-[#6366F1] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(pct, completedCount > 0 ? 4 : 0))}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-[#202938] dark:text-slate-200 bg-[#F7F9FC] dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-700/80 transition-colors cursor-pointer"
        >
          <span>{theme === 'light' ? 'Dark theme' : 'Light theme'}</span>
          {theme === 'light' ? <Moon className="w-4 h-4 text-[#3776AB]" /> : <Sun className="w-4 h-4 text-[#FFD43B]" />}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#101B35]/50 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full shadow-2xl">{content}</div>
        </div>
      )}
    </>
  );
}
