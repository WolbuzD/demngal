"use client";
/*
 * Admin area (Thierno only). English only, as decided in the plan.
 * Desktop: side menu. Phone: scrollable tabs at the top.
 * Real app: Supabase email + password account made by hand, admin role checked by the database (RLS).
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, Download, Inbox, ListChecks, LogOut, Settings, Users } from "lucide-react";
import { Mark, Splash } from "@/components/ui";
import { isDemo } from "@/lib/config";
import { adminBackend } from "@/lib/services/admin";

const NAV = [
  { href: "/admin", label: "Overview", icon: BarChart3 },
  { href: "/admin/review", label: "Review", icon: Inbox },
  { href: "/admin/prompts", label: "Prompts", icon: ListChecks },
  { href: "/admin/people", label: "Speakers", icon: Users },
  { href: "/admin/export", label: "Export", icon: Download },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [ok, setOk] = useState<boolean | null>(null);
  const isLogin = path === "/admin/login";

  useEffect(() => {
    if (isLogin) return;
    void adminBackend.isSignedIn().then((s) => {
      setOk(s);
      if (!s) router.replace("/admin/login");
    });
  }, [isLogin, router, path]);

  if (isLogin) return <>{children}</>;
  if (!ok) return <Splash />;

  return (
    <div className="min-h-dvh bg-[#f6f4ee] text-ink md:flex">
      <aside className="safe-top sticky top-0 z-30 bg-green-deep text-white md:h-dvh md:w-56 md:shrink-0">
        <div className="flex items-center gap-2 px-4 py-3">
          <Mark className="h-8 w-8 rounded-lg bg-cream p-0.5" />
          <span className="font-semibold">Ɗemngal admin</span>
          {isDemo && <span className="ml-auto rounded bg-flag-yellow px-1.5 text-[11px] font-bold text-ink md:ml-1">DEMO</span>}
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 [scrollbar-width:none] md:flex-col md:overflow-visible">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/admin" ? path === "/admin" : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-[14.5px] font-medium ${active ? "bg-white text-green-deep" : "text-white/85 hover:bg-white/10"}`}
              >
                <Icon size={17} /> {label}
              </Link>
            );
          })}
          <button
            onClick={async () => {
              await adminBackend.signOut();
              router.replace("/admin/login");
            }}
            className="flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-[14.5px] text-white/70 hover:bg-white/10 md:mt-4"
          >
            <LogOut size={17} /> Log out
          </button>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 px-3 py-4 md:px-6 md:py-6">{children}</main>
    </div>
  );
}
