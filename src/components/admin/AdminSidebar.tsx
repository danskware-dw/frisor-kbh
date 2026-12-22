"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Calendar,
  Scissors,
  Gift,
  Image as ImageIcon,
  Settings,
  LogOut,
} from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { logout } from '@/app/login/actions';

export function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

const navItems = [
  { name: 'Overblik', href: '/admin', icon: LayoutDashboard },
  { name: 'Bookinger', href: '/admin/bookings', icon: Calendar },
  { name: 'Behandlinger', href: '/admin/services', icon: Scissors },
  { name: 'Kundeklub', href: '/admin/loyalty', icon: Gift },
  { name: 'Galleri', href: '/admin/gallery', icon: ImageIcon },
  { name: 'Indstillinger', href: '/admin/settings', icon: Settings },
];

export function AdminSidebar({
  className,
  onNavigate,
}: {
  className?: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <aside className={cn("flex h-full w-64 flex-col border-r border-gray-200 bg-white", className)}>
      <div className="flex h-16 shrink-0 items-center border-b border-gray-200 px-6">
        <Link
          href="/"
          onClick={onNavigate}
          aria-label="Gå til FRISØR KBH-forsiden"
          className="rounded-sm text-xl font-bold tracking-tight text-gray-900 transition-colors hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-4"
        >
          FRISØR KBH
        </Link>
      </div>
      
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          // Sub-pages (one booking, one member, the QR page) keep their section highlighted.
          const isActive =
            pathname === item.href ||
            (item.href !== '/admin' && pathname.startsWith(`${item.href}/`));
          const Icon = item.icon;
          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "group flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-emerald-50 text-emerald-700"
                  : "text-gray-700 hover:bg-gray-50 hover:text-gray-900"
              )}
            >
              <Icon
                className={cn(
                  "mr-3 h-5 w-5 flex-shrink-0",
                  isActive ? "text-emerald-500" : "text-gray-400 group-hover:text-gray-500"
                )}
                aria-hidden="true"
              />
              {item.name}
            </Link>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-gray-200 p-4">
        <form action={logout}>
          <button
            type="submit"
            className="group flex w-full items-center rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition-colors"
          >
            <LogOut className="mr-3 h-5 w-5 text-gray-400 group-hover:text-gray-500" aria-hidden="true" />
            Log ud
          </button>
        </form>
      </div>
    </aside>
  );
}
