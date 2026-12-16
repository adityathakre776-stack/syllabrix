"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  ClipboardCheck,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Layers,
  ListChecks,
  LogOut,
  Mail,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Terminal,
  TrendingUp,
  User,
  Users,
  X,
  BarChart3,
  BookMarked,
  Bot,
  CheckCircle2,
  FolderOpen,
  Wand2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn, formatDateTime } from "@/lib/utils";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";

export type NavIconKey =
  | "dashboard"
  | "students"
  | "courses"
  | "subjects"
  | "chapters"
  | "question_bank"
  | "ai_generator"
  | "paper_builder"
  | "examinations"
  | "assignments"
  | "submissions"
  | "results"
  | "analytics"
  | "email"
  | "notifications"
  | "settings"
  | "audit"
  | "custom_test"
  | "practice"
  | "ai_assistant"
  | "performance"
  | "materials"
  | "profile"
  | "compiler";

const ICON_MAP: Record<NavIconKey, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  students: Users,
  courses: BookOpen,
  subjects: Layers,
  chapters: FolderOpen,
  question_bank: ListChecks,
  ai_generator: Wand2,
  paper_builder: FileText,
  examinations: ClipboardCheck,
  assignments: BookMarked,
  submissions: CheckCircle2,
  results: GraduationCap,
  analytics: BarChart3,
  email: Mail,
  notifications: Bell,
  settings: Settings,
  audit: ShieldAlert,
  custom_test: Sparkles,
  practice: ListChecks,
  ai_assistant: Bot,
  performance: TrendingUp,
  materials: FolderOpen,
  profile: User,
  compiler: Terminal,
};

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconKey;
  badge?: string;
}

interface AppShellProps {
  role: "admin" | "student";
  user: {
    fullName: string;
    email: string;
    avatarUrl?: string | null;
    subtitle?: string;
  };
  navItems: NavItem[];
  children: ReactNode;
}

export function AppShell({ role, user, navItems, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<
    Array<{ type: string; id: string; title: string; subtitle: string; href: string }>
  >([]);
  const [searching, setSearching] = useState(false);

  const [notifications, setNotifications] = useState<
    Array<{
      id: string;
      title: string;
      message: string;
      category: string;
      link: string | null;
      is_read: boolean;
      created_at: string;
    }>
  >([]);
  const [unreadCount, setUnreadCount] = useState(0);

  async function loadNotifications() {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications ?? []);
        setUnreadCount(data.unreadCount ?? 0);
      }
    } catch {
      // Ignore transient load failures
    }
  }

  useEffect(() => {
    if (role !== "admin") return;
    let active = true;
    fetch("/api/notifications", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setNotifications(data.notifications ?? []);
          setUnreadCount(data.unreadCount ?? 0);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [role]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (!searchOpen || searchQuery.trim().length < 2) {
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(searchQuery.trim())}`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results ?? []);
        }
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchOpen, searchQuery]);

  const visibleSearchResults =
    searchQuery.trim().length < 2 ? [] : searchResults;

  async function handleMarkAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    loadNotifications();
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const initials = user.fullName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const homeHref = role === "admin" ? "/admin/dashboard" : "/student/dashboard";

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <BrandLogo href={homeHref} />
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary lg:hidden"
          aria-label="Close navigation"
        >
          <X className="size-5" />
        </button>
      </div>

      <div className="px-4 pt-4 pb-2">
        <Badge variant="violet" className="w-full justify-center py-1 text-[11px] uppercase tracking-wider">
          {role === "admin" ? "Super Admin Console" : "Student Portal"}
        </Badge>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {navItems.map((item) => {
          const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
          const active =
            pathname === item.href ||
            (item.href !== homeHref && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              <span className="flex items-center gap-3">
                <Icon className="size-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.badge ? (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
                  )}
                >
                  {item.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border p-4">
        <div className="flex items-center gap-3 rounded-xl bg-secondary/70 p-2.5">
          <Avatar className="size-9">
            {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt={user.fullName} /> : null}
            <AvatarFallback>{initials || "U"}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">{user.fullName}</p>
            <p className="truncate text-xs text-muted-foreground">
              {user.subtitle || user.email}
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden w-68 shrink-0 border-r border-border bg-card lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 bg-card shadow-2xl">{sidebarContent}</aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-card/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </Button>
            {role === "admin" ? (
              <button
                onClick={() => setSearchOpen(true)}
                className="flex w-48 items-center justify-between rounded-xl border border-border bg-background px-3 py-2 text-sm text-muted-foreground transition-colors hover:border-indigo-400 sm:w-72"
              >
                <span className="flex items-center gap-2">
                  <Search className="size-4" />
                  <span className="truncate">Search students, courses, tests…</span>
                </span>
                <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-mono sm:inline-block">
                  ⌘K
                </kbd>
              </button>
            ) : (
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground lg:hidden">
                <span>SYLLABRIX</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />

            {/* Notifications Dropdown (Admin) */}
            {role === "admin" ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
                    <Bell className="size-4" />
                    {unreadCount > 0 ? (
                      <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    ) : null}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80">
                  <div className="flex items-center justify-between px-2.5 py-1.5">
                    <DropdownMenuLabel className="p-0">Notifications</DropdownMenuLabel>
                    {unreadCount > 0 ? (
                      <button
                        onClick={handleMarkAllRead}
                        className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        Mark all read
                      </button>
                    ) : null}
                  </div>
                  <DropdownMenuSeparator />
                  {notifications.length === 0 ? (
                    <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                      You have no notifications yet.
                    </p>
                  ) : (
                    <div className="max-h-72 overflow-y-auto">
                      {notifications.slice(0, 6).map((n) => (
                        <DropdownMenuItem
                          key={n.id}
                          onClick={async () => {
                            if (!n.is_read) {
                              await fetch("/api/notifications", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ id: n.id }),
                              });
                              loadNotifications();
                            }
                            if (n.link) router.push(n.link);
                          }}
                          className={cn(
                            "flex flex-col items-start gap-0.5 py-2.5",
                            !n.is_read && "bg-indigo-50/70 dark:bg-indigo-500/10"
                          )}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="font-semibold text-xs">{n.title}</span>
                            {!n.is_read ? (
                              <span className="size-2 rounded-full bg-indigo-600 shrink-0" />
                            ) : null}
                          </div>
                          <span className="line-clamp-2 text-xs text-muted-foreground">
                            {n.message}
                          </span>
                          <span className="text-[10px] text-muted-foreground/80">
                            {formatDateTime(n.created_at)}
                          </span>
                        </DropdownMenuItem>
                      ))}
                    </div>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => router.push("/admin/notifications")}
                    className="justify-center text-xs font-semibold text-primary"
                  >
                    View all notifications
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}

            {/* User Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-2 pl-1.5 pr-2.5">
                  <Avatar className="size-7">
                    {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt={user.fullName} /> : null}
                    <AvatarFallback>{initials || "U"}</AvatarFallback>
                  </Avatar>
                  <span className="hidden max-w-32 truncate text-sm font-medium sm:inline">
                    {user.fullName}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="flex flex-col">
                    <span className="font-semibold text-foreground">{user.fullName}</span>
                    <span className="text-xs font-normal text-muted-foreground">{user.email}</span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() =>
                    router.push(role === "admin" ? "/admin/settings" : "/student/profile")
                  }
                >
                  <User className="size-4" />
                  <span>{role === "admin" ? "System Settings" : "Profile & Settings"}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/change-password")}>
                  <KeyRound className="size-4" />
                  <span>Change Password</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleSignOut}
                  className="text-red-600 focus:text-red-600 dark:text-red-400"
                >
                  <LogOut className="size-4" />
                  <span>Sign Out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      {/* Global Search Dialog */}
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="max-w-xl p-0 overflow-hidden">
          <DialogHeader className="border-b border-border px-4 py-3">
            <DialogTitle className="sr-only">Global Platform Search</DialogTitle>
            <div className="flex items-center gap-2 pr-6">
              <Search className="size-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search courses, examinations, assignments, students..."
                className="border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
                autoFocus
              />
            </div>
          </DialogHeader>
          <div className="max-h-80 overflow-y-auto p-3">
            {searching ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Searching…</p>
            ) : searchQuery.trim().length < 2 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Type at least 2 characters to search SYLLABRIX.
              </p>
            ) : visibleSearchResults.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No matches found for &ldquo;{searchQuery}&rdquo;.
              </p>
            ) : (
              <div className="space-y-1">
                {visibleSearchResults.map((item) => (
                  <button
                    key={`${item.type}-${item.id}`}
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery("");
                      router.push(item.href);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-secondary"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{item.subtitle}</p>
                    </div>
                    <Badge variant="violet" className="shrink-0">
                      {item.type}
                    </Badge>
                  </button>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
