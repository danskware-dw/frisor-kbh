"use client";

import { Menu, UserCircle } from "lucide-react";

export function AdminHeader({
  adminName,
  onMenuClick,
}: {
  adminName: string;
  onMenuClick: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-gray-200 bg-white/95 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900 md:hidden"
        aria-label="Åbn menu"
      >
        <Menu className="h-6 w-6" aria-hidden="true" />
      </button>

      <span className="min-w-0 flex-1 truncate text-base font-bold tracking-tight text-gray-900 sm:hidden">
        FRISØR KBH
      </span>

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
        <div className="flex items-center gap-2">
          <UserCircle className="h-8 w-8 text-gray-400" />
          <span className="hidden max-w-40 truncate text-sm font-medium text-gray-700 lg:inline">{adminName}</span>
        </div>
      </div>
    </header>
  );
}
