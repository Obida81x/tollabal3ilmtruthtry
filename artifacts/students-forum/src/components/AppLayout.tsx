import {HubLink} from "./Hub";
import { type ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  FiHome as Home, FiMessageCircle as Mail, FiUsers as Users, FiSearch as Search,
  FiBookOpen as BookOpen, FiVideo as Video, FiLogOut as LogOut, FiGrid as Menu,
  FiDownload as Download, FiX as X, FiChevronRight as ChevronRight,
  FiUser as UserCircle, FiShield as Shield, FiFileText as Newspaper, FiClipboard as GraduationCap,
} from "react-icons/fi";
import { Scale } from "lucide-react";
import { useAuth, finishLogout } from "@/lib/auth";
import { useLogout } from "@workspace/api-client-react";
import { Logo } from "@/components/Logo";
import { InitialsAvatar } from "@/components/InitialsAvatar";
import { Button } from "@/components/ui/button";
import { GeometricPattern } from "@/components/Pattern";
import { LanguageToggle } from "@/components/LanguageToggle";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/i18n";

export function AppLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { user } = useAuth();
  const logout = useLogout();
  const { t, lang } = useTranslation();
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!moreOpen) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [moreOpen]);
  useEffect(() => setMoreOpen(false), [location]);

  const navItems = [
    { path: "/home", labelKey: "nav.dashboard", icon: Home, testId: "link-nav-home" },
    {path:"/messages",labelKey:"nav.messages",icon:Mail,testId:"link-messages"},
    { path: "/sessions", labelKey: "nav.sessions", icon: Video, testId: "link-nav-sessions" },
    { path: "/library", labelKey: "nav.library", icon: BookOpen, testId: "link-nav-library" },
    { path: "/tests", labelKey: "nav.tests", icon: GraduationCap, testId: "link-nav-tests" },
    user?.isAdmin||user?.isMainAdmin?{path:"/members",labelKey:"nav.members",icon:Users,testId:"link-nav-members"}:{path:"/search",labelKey:"nav.search",icon:Search,testId:"link-search"},
    { path: "/fatawa", labelKey: "nav.fatawa", icon: Scale, testId: "link-nav-fatawa" },
    {path:"/about",labelKey:"nav.about",icon:Newspaper,testId:"link-about"},
    {path:"/download", labelKey:"nav.download", icon:Download,testId:"link-download"},
    ...(user?.isAdmin
      ? [{ path: "/admin", labelKey: "nav.admin", icon: Shield, testId: "link-nav-admin" }]
      : []),
  ];

  // First 4 items pinned in the bottom bar; rest go into the "More" sheet
  const currentItem = navItems.find(item => location === item.path || location.startsWith(item.path + "/"));
  const title = currentItem && currentItem.path !== "/home"
    ? t(currentItem.labelKey)
    : t(lang === "ar" ? "ar.studentsOfIlm" : "app.name.en");
  const pinnedNav = navItems.slice(0, 4);
  const moreNav = navItems.slice(4);

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: finishLogout,
    });
  };

  const isMoreActive = moreNav.some(
    (item) => location === item.path || location.startsWith(item.path + "/"),
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="flex min-h-screen">
        {/* ── Desktop sidebar ─────────────────────────────────────── */}
        <aside className="hidden lg:flex w-72 flex-col border-e border-border bg-sidebar text-sidebar-foreground relative overflow-hidden">
          <div className="absolute inset-0 pointer-events-none">
            <GeometricPattern opacity={0.05} />
          </div>
          <div className="relative px-4 pt-5 pb-3 border-b border-sidebar-border flex flex-wrap items-center justify-between gap-2">
            <Link href={user ? "/home" : "/"} data-testid="link-home-logo">
              <Logo size="md" />
            </Link>
            <LanguageToggle />
          </div>
          <nav className="relative flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {user&&<HubLink/>}
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = (location.startsWith("/halaqah")&&item.path==="/messages")||(location==="/feed"&&item.path==="/home")||location === item.path || location.startsWith(item.path + "/");
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  key={item.path}
                  href={item.path}
                  data-testid={item.testId}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-colors",
                    active
                      ? "bg-muted text-primary font-bold"
                      : "text-sidebar-foreground hover:bg-sidebar-accent",
                  )}
                >
                  <Icon className="size-[22px]" />
                  <span>{t(item.labelKey)}</span>
                </Link>
              );
            })}
          </nav>
          <div className="relative border-t border-sidebar-border p-3">
            {user ? (
              <div className="space-y-2">
                <Link
                  href={`/profile/${user.id}`}
                  data-testid="link-current-profile"
                  className="flex items-center gap-3 px-2 py-2 rounded-md hover:bg-sidebar-accent transition-colors"
                >
                  <InitialsAvatar src={user.avatarUrl} name={user.displayName} size="md" testId="avatar-current" />
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-sm font-medium" data-testid="text-current-name">
                      {user.displayName}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">@{user.username}</div>
                  </div>
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start gap-2"
                  onClick={handleLogout}
                  disabled={logout.isPending}
                  data-testid="button-logout"
                >
                  <LogOut className="h-4 w-4" />
                  {t("common.signOut")}
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <Button asChild className="w-full" data-testid="button-sidebar-login">
                  <Link href="/login">{t("common.signIn")}</Link>
                </Button>
                <Button asChild variant="outline" className="w-full" data-testid="button-sidebar-register">
                  <Link href="/register">{t("common.createAccount")}</Link>
                </Button>
              </div>
            )}
          </div>
        </aside>

        {/* ── Mobile + content column ──────────────────────────────── */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Mobile top header */}
          <header className="lg:hidden flex items-center justify-between border-b border-border px-4 py-3 bg-card">
            <Link className="min-w-0 flex-1 me-2" href={user ? "/home" : "/"}>
              <div className="flex gap-2 items-center">
                <Logo size="sm" showWordmark={false} />
                {user && <span className="truncate text-primary font-bold text-[clamp(16px,4.8vw,24px)]" style={{fontFamily:"Amiri, serif"}}>{title}</span>}
              </div>
            </Link>
            <div className="flex items-center gap-2">
              {user ? (
                <>
                  <HubLink />
                  <Link href="/search" aria-label={t("nav.search")} className="grid size-10 place-items-center rounded-lg bg-muted text-primary">
                    <Search size={21} />
                  </Link>
                </>
              ) : <LanguageToggle />}
              {user ? (
                <Link href={`/profile/${user.id}`} data-testid="link-mobile-profile">
                  <InitialsAvatar src={user.avatarUrl} name={user.displayName} size="sm" />
                </Link>
              ) : (
                <>
                  <Button asChild size="sm" variant="ghost">
                    <Link href="/login">{t("common.signIn")}</Link>
                  </Button>
                  <Button asChild size="sm">
                    <Link href="/register">{t("common.join")}</Link>
                  </Button>
                </>
              )}
            </div>
          </header>

          {/* Mobile bottom tab bar */}
          <nav className="mobile-tabs lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-card border-t border-border flex justify-around">
            {pinnedNav.map((item) => {
              const Icon = item.icon;
              const active = (location.startsWith("/halaqah")&&item.path==="/messages")||(location==="/feed"&&item.path==="/home")||location === item.path || location.startsWith(item.path + "/");
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  key={item.path}
                  href={item.path}
                  data-testid={`mobile-${item.testId}`}
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex flex-col items-center gap-0.5 px-0.5 py-1 text-[11px] font-bold",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span>{t(item.labelKey)}</span>
                </Link>
              );
            })}

            {/* "More" tab */}
            <button
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              data-testid="mobile-nav-more"
              className={cn(
                "flex flex-col items-center gap-0.5 px-0.5 py-1 text-[11px] font-bold transition-colors",
                moreOpen || isMoreActive ? "text-primary" : "text-muted-foreground",
              )}
            >
              {moreOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              <span>{t("common.more")}</span>
            </button>
          </nav>

          {/* "More" slide-up sheet */}
          {moreOpen && (
            <>
              {/* Backdrop */}
              <div
                className="lg:hidden fixed inset-0 z-30 bg-black/40"
                onClick={() => setMoreOpen(false)}
              />
              {/* Sheet */}
              <div className="mobile-sheet lg:hidden fixed bottom-[calc(72px+env(safe-area-inset-bottom))] max-h-[calc(100dvh-80px-env(safe-area-inset-bottom))] overflow-y-auto left-0 right-0 z-40 bg-card border-t border-border rounded-t-2xl shadow-xl animate-in slide-in-from-bottom-4 duration-200">
                {/* Handle */}
                <div className="flex justify-center pt-3 pb-1">
                  <div className="w-10 h-1 rounded-full bg-border" />
                </div>

                {/* User info */}
                {user && (
                  <div className="px-4 py-3 border-b border-border flex items-center gap-3">
                    <InitialsAvatar src={user.avatarUrl} name={user.displayName} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{user.displayName}</div>
                      <div className="text-xs text-muted-foreground truncate">@{user.username}</div>
                    </div>
                  </div>
                )}

                {user && <div className="px-4 py-2"><LanguageToggle /></div>}
                {/* More nav items */}
                <nav className="px-2 py-2 space-y-0.5">
                  {moreNav.map((item) => {
                    const Icon = item.icon;
                    const active = (location.startsWith("/halaqah")&&item.path==="/messages")||(location==="/feed"&&item.path==="/home")||location === item.path || location.startsWith(item.path + "/");
                    return (
                      <Link
                        aria-current={active ? "page" : undefined}
                  key={item.path}
                        href={item.path}
                        data-testid={`mobile-more-${item.testId}`}
                        onClick={() => setMoreOpen(false)}
                        className={cn(
                          "flex items-center gap-3 px-3 py-3 rounded-xl text-sm transition-colors",
                          active
                            ? "bg-primary/10 text-primary font-medium"
                            : "hover:bg-accent text-foreground",
                        )}
                      >
                        <Icon className="h-5 w-5 shrink-0" />
                        <span className="flex-1">{t(item.labelKey)}</span>
                        {active && <ChevronRight className="h-4 w-4 text-primary" />}
                      </Link>
                    );
                  })}
                </nav>

                {/* Logout */}
                {user && (
                  <div className="px-2 pb-4 pt-1 border-t border-border mt-1">
                    <button
                      onClick={handleLogout}
                      disabled={logout.isPending}
                      data-testid="button-mobile-logout"
                      className="flex items-center gap-3 w-full px-3 py-3 rounded-xl text-sm text-destructive hover:bg-destructive/10 transition-colors"
                    >
                      <LogOut className="h-5 w-5 shrink-0" />
                      <span>{t("common.signOut")}</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          <main className="flex-1 pb-[calc(80px+env(safe-area-inset-bottom))] lg:pb-0">
          {children}</main>

          <footer className="hidden lg:flex items-center justify-center gap-2 border-t border-border py-4 text-xs text-muted-foreground">
            <UserCircle className="h-3 w-3" />
            <span>{t("app.footer")}</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
