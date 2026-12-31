"use client";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { usePathname } from "next/navigation";
import { LogOut, Boxes, CalendarClock, KeyRound, Server, Settings } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useRole } from "@/lib/use-role";
import { useMe } from "@/lib/use-me";
import { AccountMenu } from "@/components/account-menu";

function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-1 ${active ? "text-slate-100" : "hover:text-slate-200"}`}
    >
      {children}
    </Link>
  );
}

/** A link in the phone tab bar: icon over a short label, at least 44px to tap. */
function TabLink({ href, active, icon, label }: { href: string; active: boolean; icon: React.ReactNode; label: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${
        active ? "text-ark-accent" : "text-slate-400 active:text-slate-200"
      }`}
    >
      {icon}
      {label}
    </Link>
  );
}

export function AppHeader() {
  const { token, logout } = useAuth();
  const role = useRole();
  const me = useMe();
  const pathname = usePathname();
  if (pathname === "/login" || pathname === "/setup") return null;

  return (
    <>
    <header className="border-b border-ark-border bg-ark-panel">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-4 sm:gap-6">
          <Link href="/" className="flex items-center gap-2 font-semibold text-slate-100" title="Palisade" aria-label="Palisade">
            <Logo className="h-6 w-6" />
            <span>Palisade</span>
          </Link>
          {token && (
            <nav aria-label="Main" className="hidden items-center gap-4 text-sm text-slate-400 sm:flex">
              <NavLink href="/" active={pathname === "/" || pathname.startsWith("/servers/")}>
                Servers
              </NavLink>
              <NavLink href="/clusters" active={pathname.startsWith("/clusters")}>
                <Boxes className="hidden h-4 w-4 sm:block" /> Clusters
              </NavLink>
              {me && !me.restricted && (
                <NavLink href="/schedules" active={pathname.startsWith("/schedules")}>
                  <CalendarClock className="hidden h-4 w-4 sm:block" /> Schedules
                </NavLink>
              )}
              <NavLink href="/steam" active={pathname.startsWith("/steam")}>
                <KeyRound className="hidden h-4 w-4 sm:block" /> Steam
              </NavLink>
              {role === "admin" && (
                <NavLink href="/settings" active={pathname.startsWith("/settings")}>
                  <Settings className="hidden h-4 w-4 sm:block" /> Settings
                </NavLink>
              )}
            </nav>
          )}
        </div>
        {token && (
          <div className="flex items-center gap-2">
            <AccountMenu />
            <button onClick={logout} className="btn-secondary min-h-11 min-w-11 justify-center sm:min-h-0 sm:min-w-0" title="Sign out" aria-label="Sign out">
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        )}
      </div>
    </header>
    {token && (
      // Phones: every page one tap away at the bottom, where a thumb reaches (the header links need more width).
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-ark-border bg-ark-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
      >
        <TabLink href="/" active={pathname === "/" || pathname.startsWith("/servers/")} icon={<Server className="h-5 w-5" />} label="Servers" />
        <TabLink href="/clusters" active={pathname.startsWith("/clusters")} icon={<Boxes className="h-5 w-5" />} label="Clusters" />
        {me && !me.restricted && (
          <TabLink href="/schedules" active={pathname.startsWith("/schedules")} icon={<CalendarClock className="h-5 w-5" />} label="Schedules" />
        )}
        <TabLink href="/steam" active={pathname.startsWith("/steam")} icon={<KeyRound className="h-5 w-5" />} label="Steam" />
        {role === "admin" && (
          <TabLink href="/settings" active={pathname.startsWith("/settings")} icon={<Settings className="h-5 w-5" />} label="Settings" />
        )}
      </nav>
    )}
    </>
  );
}
