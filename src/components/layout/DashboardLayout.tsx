import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { 
  ArrowLeft,
  LayoutDashboard, 
  FileText, 
  BookOpen, 
  FileCheck2,
  Settings, 
  LogOut, 
  Plus, 
  Menu,
  X,
  Shield,
  FileSearch,
  HelpCircle,
  Lightbulb,
  ChevronsUpDown,
  GraduationCap,
  UserCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Presentation,
  MessageSquareWarning,
  PenLine,
  Sparkles,
  Highlighter,
  ClipboardCheck
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useReportProblem } from '@/contexts/feedbackContextValue';
import { isSupabaseConfigured } from '@/lib/runtimeConfig';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { WorkspaceBreadcrumbs } from './WorkspaceBreadcrumbs';
import { PreparedDownloadRegion } from './PreparedDownloadRegion';
import { observeCssHeight } from '@/lib/measuredCssHeight';
import { isWorkspaceNavActive, workspaceBackRoute, workspaceBreadcrumbs, workspaceNavigation, type WorkspaceRole, type WorkspaceNavIcon } from '@/lib/workspaceNavigation';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import {
  applyFontSizePreference,
  applyReduceMotionPreference,
  getPrivacyModePreference,
  getSidebarDefaultPreference,
  SIDEBAR_DEFAULT_KEY,
  USER_PREFERENCE_EVENT,
} from '@/lib/userPreferences';

interface NavItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  badge?: string;
  active?: boolean;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
  desktopCollapsed?: boolean;
}

const navigationIcons: Record<WorkspaceNavIcon, React.ReactNode> = {
  home: <LayoutDashboard size={18}/>, projects: <FileText size={18}/>,
  topic: <Lightbulb size={18}/>, chapters: <BookOpen size={18}/>,
  document: <FileSearch size={18}/>, writing: <PenLine size={18}/>,
  wording: <Sparkles size={18}/>, sources: <Highlighter size={18}/>,
  slides: <Presentation size={18}/>, guidelines: <BookOpen size={18}/>,
  marking: <ClipboardCheck size={18}/>, help: <HelpCircle size={18}/>,
  feedback: <MessageSquareWarning size={18}/>, school: <GraduationCap size={18}/>,
  supervisor: <UserCheck size={18}/>, students: <GraduationCap size={18}/>,
};

const NavItem: React.FC<NavItemProps> = ({
  to,
  icon,
  label,
  badge,
  active,
  onClick,
  desktopCollapsed,
}) => {
  return (
    <Link
      to={to}
      className={cn(
        "relative flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none",
        desktopCollapsed && "lg:justify-center lg:gap-0 lg:px-2",
        active
          ? "bg-primary/[0.07] text-primary before:absolute before:left-0 before:top-3 before:h-5 before:w-[3px] before:rounded-r before:bg-primary"
          : "text-foreground/70 hover:bg-muted hover:text-foreground"
      )}
      onClick={onClick}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      title={desktopCollapsed ? label : undefined}
    >
      <span className="flex w-5 shrink-0 items-center justify-center" aria-hidden="true">
        {icon}
      </span>
      <span
        className={cn(
          "min-w-0 truncate",
          desktopCollapsed && "lg:hidden"
        )}
      >
        {label}
      </span>
      {badge && (
        <span className={cn(
          "ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary",
          desktopCollapsed && "lg:hidden"
        )}>
          {badge}
        </span>
      )}
    </Link>
  );
};

interface DashboardLayoutProps {
  children: React.ReactNode;
}

const NAVIGATION_STACK_KEY = 'uhpab:navigation-stack';
let inMemoryNavigationStack: string[] = [];

const readNavigationStack = () => {
  if (inMemoryNavigationStack.length > 0) return inMemoryNavigationStack;
  if (typeof window === 'undefined') return [];

  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(NAVIGATION_STACK_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
};

const writeNavigationStack = (stack: string[]) => {
  inMemoryNavigationStack = stack.slice(-20);
  if (typeof window === 'undefined') return;

  try {
    window.sessionStorage.setItem(NAVIGATION_STACK_KEY, JSON.stringify(inMemoryNavigationStack));
  } catch {
    // In-memory history still keeps the header back button working during this app session.
  }
};

const getSameOriginReferrerRoute = (currentRoute: string) => {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.referrer) return null;

  try {
    const referrerUrl = new URL(document.referrer);
    if (referrerUrl.origin !== window.location.origin) return null;

    const referrerRoute = `${referrerUrl.pathname}${referrerUrl.search}${referrerUrl.hash}`;
    return referrerRoute && referrerRoute !== currentRoute ? referrerRoute : null;
  } catch {
    return null;
  }
};

const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const { user, logout, isPremium, isSchoolAdmin, isSchoolSupervisor, isSchoolStudent } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const reportProblem = useReportProblem();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (headerRef.current && contentRef.current) return observeCssHeight(headerRef.current, contentRef.current, '--workspace-header-height');
  }, []);
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(
    () => getSidebarDefaultPreference() === "compact"
  );
  const [canGoBack, setCanGoBack] = useState(false);
  const [privacyMode, setPrivacyMode] = useState(() => getPrivacyModePreference());
  const routeKey = `${location.pathname}${location.search}${location.hash}`;
  const schoolAdmin = isSchoolAdmin();
  const schoolSupervisor = isSchoolSupervisor();
  const schoolStudent = isSchoolStudent();
  const schoolStaff = schoolAdmin || schoolSupervisor || schoolStudent;
  const workspaceRole: WorkspaceRole = schoolAdmin ? 'school-admin' : schoolSupervisor ? 'school-supervisor' : schoolStudent ? 'school-student' : 'researcher';
  const navigation = workspaceNavigation(workspaceRole);
  const homeRoute = navigation.home.to;

  const handleLogout = async () => {
    try {
      await logout();
      toast.success("Logged out successfully");
      navigate('/login');
    } catch (error) {
      console.error("Logout error:", error);
      toast.error(error instanceof Error ? error.message : "Sign-out could not be confirmed. Reconnect before sharing this device.");
    }
  };

  const closeMobileSidebar = () => {
    setIsSidebarOpen(false);
  };


  useEffect(() => {
    if (!location.hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const content = contentRef.current;
    const sync = () => {
      sidebarRef.current?.toggleAttribute('inert', !desktop.matches && !isSidebarOpen);
      content?.toggleAttribute('inert', !desktop.matches && isSidebarOpen);
      if (desktop.matches && isSidebarOpen) setIsSidebarOpen(false);
    };
    sync();
    desktop.addEventListener('change', sync);
    return () => {
      desktop.removeEventListener('change', sync);
      content?.removeAttribute('inert');
    };
  }, [isSidebarOpen]);

  useEffect(() => {
    if (!isSidebarOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () => Array.from(sidebarRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), summary') || [])
      .filter((element) => element.getClientRects().length > 0);
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest('[role="menu"], [role="listbox"]')) return;
      if (event.key === 'Escape') setIsSidebarOpen(false);
      if (event.key !== 'Tab') return;
      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
    };
  }, [isSidebarOpen]);

  useEffect(() => {
    const stack = readNavigationStack();
    const referrerBackRoute = getSameOriginReferrerRoute(routeKey);
    const fallbackBackRoute = workspaceBackRoute(location.pathname, location.search, workspaceRole);
    const last = stack[stack.length - 1];
    let nextStack = stack;

    if (last === routeKey) {
      nextStack = stack;
    } else if (stack[stack.length - 2] === routeKey) {
      nextStack = stack.slice(0, -1);
    } else {
      const existingIndex = stack.lastIndexOf(routeKey);
      nextStack = existingIndex >= 0 ? stack.slice(0, existingIndex + 1) : [...stack, routeKey];
    }

    writeNavigationStack(nextStack);
    setCanGoBack(nextStack.length > 1 || Boolean(referrerBackRoute) || Boolean(fallbackBackRoute));
  }, [location.pathname, location.search, routeKey, workspaceRole]);

  useEffect(() => {
    const syncPreferences = (event?: Event) => {
      applyFontSizePreference();
      applyReduceMotionPreference();
      setPrivacyMode(getPrivacyModePreference());

      if (
        event instanceof CustomEvent &&
        event.detail?.key === SIDEBAR_DEFAULT_KEY
      ) {
        setIsDesktopSidebarCollapsed(getSidebarDefaultPreference() === "compact");
      }
    };

    const syncStoragePreferences = (event: StorageEvent) => {
      if (!event.key) return;
      syncPreferences();
      if (event.key === SIDEBAR_DEFAULT_KEY) {
        setIsDesktopSidebarCollapsed(getSidebarDefaultPreference() === "compact");
      }
    };

    syncPreferences();
    window.addEventListener(USER_PREFERENCE_EVENT, syncPreferences);
    window.addEventListener("storage", syncStoragePreferences);

    return () => {
      window.removeEventListener(USER_PREFERENCE_EVENT, syncPreferences);
      window.removeEventListener("storage", syncStoragePreferences);
    };
  }, []);

  const handleGoBack = () => {
    const stack = readNavigationStack();
    if (stack.length > 1) {
      const previousRoute = stack[stack.length - 2];
      const nextStack = stack.slice(0, -1);
      writeNavigationStack(nextStack);
      setCanGoBack(nextStack.length > 1);
      closeMobileSidebar();
      navigate(previousRoute);
      return;
    }

    const referrerBackRoute = getSameOriginReferrerRoute(routeKey);
    if (referrerBackRoute) {
      writeNavigationStack([referrerBackRoute]);
      setCanGoBack(false);
      closeMobileSidebar();
      navigate(referrerBackRoute);
      return;
    }

    const fallbackBackRoute = workspaceBackRoute(location.pathname, location.search, workspaceRole);
    if (fallbackBackRoute) {
      writeNavigationStack([fallbackBackRoute]);
      setCanGoBack(fallbackBackRoute !== homeRoute);
      closeMobileSidebar();
      navigate(fallbackBackRoute);
    }
  };

  const breadcrumbs = workspaceBreadcrumbs(location.pathname, location.search, workspaceRole);
  const showPrimaryAction = schoolStaff && location.pathname !== homeRoute;
  const primaryActionLabel = schoolAdmin ? "School workspace" : schoolSupervisor ? "Supervisor workspace" : schoolStudent ? "Student workspace" : "Create project";
  const primaryActionRoute = schoolStaff ? homeRoute : "/projects/new";
  const planLabel = schoolAdmin ? "School plan" : schoolSupervisor ? "Supervisor" : schoolStudent ? "Student" : isPremium() ? "Premium" : "Free";
  const visibleUserName = privacyMode ? "Private workspace" : user?.name;
  const visibleUserEmail = privacyMode ? "Identity hidden on this screen" : user?.email;
  const userInitials =
    privacyMode
      ? "UR"
      : user?.name
      ?.split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() ||
    user?.email?.slice(0, 2).toUpperCase() ||
    "UR";
  const isNavActive = (to: string) => isWorkspaceNavActive(to, location.pathname);

  return (
    <div className={cn("study-surface workspace-shell flex min-h-screen", location.pathname === '/dashboard' && 'research-dashboard-shell')}
      style={{ '--workspace-nav-width': isDesktopSidebarCollapsed ? '4.75rem' : '17rem' } as React.CSSProperties}>
      <a href="#workspace-main" className="sr-only fixed left-4 top-3 z-[60] rounded-md bg-card p-3 text-sm font-medium shadow-md focus:not-sr-only" onClick={() => document.getElementById('workspace-main')?.focus()}>Skip to workspace</a>
      {/* Backdrop overlay */}
      {isSidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity lg:hidden"
          onClick={closeMobileSidebar}
        />
      )}
      
      {/* Sidebar */}
      <aside id="workspace-navigation" ref={sidebarRef} aria-label="Workspace navigation" role={isSidebarOpen ? 'dialog' : undefined} aria-modal={isSidebarOpen ? true : undefined}
        className={cn(
          "fixed inset-y-0 left-0 z-50 h-dvh w-72 max-w-[calc(100vw-3rem)] shrink-0 overflow-hidden border-r bg-card shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none lg:sticky lg:top-0 lg:z-20 lg:visible lg:w-[var(--workspace-nav-width)] lg:max-w-none lg:translate-x-0 lg:shadow-none lg:transition-none",
          isSidebarOpen ? "visible translate-x-0" : "invisible -translate-x-full"
        )}
      >
        <div className={cn(
          "flex h-full w-full flex-col"
        )}>
          <div className={cn("flex min-h-16 items-center justify-between border-b border-border/60 px-5 py-3", isDesktopSidebarCollapsed && "lg:justify-center lg:px-3")}>
            <div
              className="min-w-0"
              title="UHPAB Study"
              onClick={closeMobileSidebar}
            >
              <BrandLogo
                to={homeRoute}
                title="UHPAB Study"
                markClassName="h-9 w-9"
                textClassName={cn(
                  isDesktopSidebarCollapsed && "lg:hidden"
                )}
              />
            </div>
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={closeMobileSidebar} aria-label="Close navigation" title="Close navigation">
              <X size={20} />
            </Button>
          </div>
          
          <nav aria-label="Main navigation" className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {navigation.groups.map((group, groupIndex) => {
              const optional = group.items.some(item => item.icon === 'guidelines' || item.icon === 'help');
              const current = group.items.some(item => isNavActive(item.to));
              const links = (
                <div className="space-y-1">
                  {group.items.map((item) => (
                    <NavItem
                      key={item.to}
                      to={item.to}
                      icon={navigationIcons[item.icon]}
                      label={item.label}
                      active={isNavActive(item.to)}
                      onClick={closeMobileSidebar}
                      desktopCollapsed={isDesktopSidebarCollapsed}
                    />
                  ))}
                </div>
              );
              return (
                <div key={group.label}>
                  {groupIndex > 0 && <Separator className="my-2" />}
                  {optional && (!isDesktopSidebarCollapsed || isSidebarOpen) ? (
                    <details key={String(current)} open={current}>
                      <summary className="min-h-11 cursor-pointer rounded-md px-3 py-3 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">{group.label}</summary>
                      {links}
                    </details>
                  ) : (
                    <>
                      <p className={cn("px-3 pb-1 text-xs font-medium text-muted-foreground", isDesktopSidebarCollapsed && "lg:hidden")}>{group.label}</p>
                      {links}
                    </>
                  )}
                </div>
              );
            })}
          </nav>
          
          <div className="shrink-0 space-y-2 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <NavItem to="/settings" icon={<Settings size={18} />} label="Settings" active={isNavActive('/settings')} onClick={closeMobileSidebar} desktopCollapsed={isDesktopSidebarCollapsed} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label="Account menu" title="Account menu" className={cn("flex min-h-12 w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", isDesktopSidebarCollapsed && "lg:justify-center lg:px-0")}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-primary/10 bg-primary/[0.06] text-xs font-semibold text-primary">{userInitials}</span>
                  <span className={cn("min-w-0 flex-1", isDesktopSidebarCollapsed && "lg:hidden")}>
                    <span className="block truncate text-sm font-medium">{visibleUserName || 'My account'}</span>
                    <span className="block text-xs text-muted-foreground">{planLabel}</span>
                  </span>
                  <ChevronsUpDown size={15} className={cn("shrink-0 text-muted-foreground", isDesktopSidebarCollapsed && "lg:hidden")} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-60 max-w-[calc(100vw-2rem)]">
                <DropdownMenuLabel className="min-w-0 font-normal"><span className="block truncate font-medium">{visibleUserName || 'My account'}</span><span className="block truncate text-xs text-muted-foreground">{visibleUserEmail}</span></DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => { navigate('/settings'); closeMobileSidebar(); }}><Settings size={16} className="mr-2" />Account settings</DropdownMenuItem>
                {!schoolStaff && <DropdownMenuItem onSelect={() => { navigate('/premium'); closeMobileSidebar(); }}><Shield size={16} className="mr-2" />{isPremium() ? 'My premium plan' : 'View plans'}</DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => { closeMobileSidebar(); void handleLogout(); }}><LogOut size={16} className="mr-2" />Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </aside>
      
      {/* Main content */}
      <div ref={contentRef} className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header ref={headerRef} className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur-xl">
          <div className="container flex min-h-16 items-center gap-2 py-2 sm:gap-3">
            <Button 
              variant="ghost" 
              size="icon" 
              className="shrink-0 lg:hidden"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open mobile navigation"
              title="Open mobile navigation"
              aria-expanded={isSidebarOpen}
              aria-controls="workspace-navigation"
            >
              <Menu size={20} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden shrink-0 lg:inline-flex"
              onClick={() => setIsDesktopSidebarCollapsed((current) => !current)}
              aria-label={isDesktopSidebarCollapsed ? "Open navigation" : "Collapse navigation"}
              title={isDesktopSidebarCollapsed ? "Open navigation" : "Collapse navigation"}
              aria-expanded={!isDesktopSidebarCollapsed}
              aria-controls="workspace-navigation"
            >
              {isDesktopSidebarCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </Button>
            {canGoBack && (
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11 shrink-0 gap-1.5 px-2 text-muted-foreground hover:text-foreground sm:min-h-9"
                onClick={handleGoBack}
                aria-label="Go back to previous page"
                title="Go back"
              >
                <ArrowLeft size={16} />
                <span className="hidden sm:inline">Back</span>
              </Button>
            )}

            <div className="min-w-0 flex-1">
              <WorkspaceBreadcrumbs items={breadcrumbs}/>
            </div>
            
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <Button variant="ghost" size="icon" className="shrink-0" onClick={() => reportProblem()} aria-label="Report a problem" title="Report a problem"><MessageSquareWarning size={18} /></Button>
              {showPrimaryAction && (
                <Button
                  variant="default"
                  size="sm"
                  className="h-10 w-10 gap-2 p-0 sm:h-9 sm:w-auto sm:px-3"
                  aria-label={primaryActionLabel}
                  title={primaryActionLabel}
                  onClick={() => navigate(primaryActionRoute)}
                >
                  {schoolAdmin ? <GraduationCap size={15} /> : schoolSupervisor ? <UserCheck size={15} /> : schoolStudent ? <FileCheck2 size={15} /> : <Plus size={15} />}
                  <span className="hidden sm:inline">{primaryActionLabel}</span>
                </Button>
              )}
            </div>
          </div>
        </header>
        <PreparedDownloadRegion />
        
        {/* Main */}
        {!isSupabaseConfigured && schoolStaff && (/^\/(school-dashboard|student-workspace|supervisor-dashboard|supervisor-students)/.test(location.pathname) || location.pathname === '/getting-started') && (
          <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <div className="container"><strong>Local demonstration.</strong> Candidate records, submissions and comments stay in this browser and are not sent to other accounts. Use test information only.</div>
          </div>
        )}
        <main id="workspace-main" tabIndex={-1} className="min-w-0 flex-1 scroll-mt-20 outline-none">
          {children}
        </main>
        
        {/* Footer */}
        <footer className="border-t bg-card py-4">
            <div className="container flex flex-col gap-3 text-sm text-muted-foreground xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <BrandLogo to={homeRoute} markClassName="h-8 w-8" textClassName="font-semibold text-foreground" />
              <span className="hidden h-4 w-px bg-border sm:block" />
              <p className="min-w-0 text-xs leading-5 sm:text-sm">
                {schoolAdmin
                  ? "School administration workspace for UHPAB research candidates."
                  : schoolSupervisor
                    ? "Supervisor review workspace for assigned UHPAB research candidates."
                    : schoolStudent
                      ? "Student submission workspace for school research supervision."
                  : "Research workspace for UHPAB proposals and reports."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <p>Copyright {new Date().getFullYear()} UHPAB Research Assistant.</p>
              <Link to="/privacy" className="inline-flex min-h-10 items-center hover:text-foreground">Privacy Policy</Link>
              <Link to="/terms" className="inline-flex min-h-10 items-center hover:text-foreground">Terms of Service</Link>
              <a href="/third-party-notices.txt" className="inline-flex min-h-10 items-center hover:text-foreground">Open-source notices</a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default DashboardLayout;
