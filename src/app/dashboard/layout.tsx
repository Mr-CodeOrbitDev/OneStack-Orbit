import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { Credit } from "@/components/Credit";
import { DashNav } from "@/components/DashNav";
import { Logo } from "@/components/Logo";
import { requireUser } from "@/lib/session";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop / tablet: sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-zinc-800 bg-zinc-950 p-4 md:flex">
        <Link href="/dashboard" className="px-2 py-2" aria-label="OneStack home">
          <Logo />
        </Link>
        <nav className="mt-8 flex-1" aria-label="Main">
          <DashNav variant="side" />
        </nav>
        <div className="border-t border-zinc-800 pt-4">
          <div className="flex items-center gap-3 px-1">
            <Avatar login={user.login} url={user.avatarUrl} />
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{user.name ?? user.login}</div>
              <div className="truncate text-xs text-zinc-500">@{user.login}</div>
            </div>
          </div>
          <form action="/api/auth/logout" method="post" className="mt-3">
            <button className="w-full rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800">
              Sign out
            </button>
          </form>
          <Credit className="mt-4 px-1" />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Phone: top bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-zinc-800 bg-zinc-950/85 px-5 py-3 backdrop-blur md:hidden">
          <Link href="/dashboard" aria-label="OneStack home">
            <Logo size={24} />
          </Link>
          <Link href="/dashboard/settings" aria-label="Settings">
            <Avatar login={user.login} url={user.avatarUrl} size={30} />
          </Link>
        </header>

        <main className="mx-auto max-w-5xl px-5 py-6 pb-28 md:px-8 md:py-10 md:pb-12">{children}</main>
      </div>

      {/* Phone: bottom tab bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-800 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <DashNav variant="bottom" />
      </nav>
    </div>
  );
}
