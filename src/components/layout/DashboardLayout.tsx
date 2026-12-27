import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Portal as TooltipPortal } from '@radix-ui/react-tooltip';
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
  Search,
  HelpCircle,
  Lightbulb,
  ChevronsUpDown,
  ChevronDown,
  LibraryBig,
  GraduationCap,
  UserCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Presentation,
  MessageSquareWarning,
  MessagesSquare,
  Bell,
  PenLine,
  Sparkles,
  Highlighter,
  ClipboardCheck
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useReportProblem } from '@/contexts/feedbackContextValue';
import { isSupabaseConfigured } from '@/lib/runtimeConfig';
import { useReviewAlerts } from '@/lib/manuscriptReview';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { WorkspaceBreadcrumbs } from './WorkspaceBreadcrumbs';
import { PreparedDownloadRegion } from './PreparedDownloadRegion';
import './navigation.css';
import { observeCssHeight } from '@/lib/measuredCssHeight';
import { isWorkspaceNavActive, workspaceBackRoute, workspaceBreadcrumbs, workspaceNavigation, type WorkspaceRole, type WorkspaceNavIcon } from '@/lib/workspaceNavigation';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import {
  applyFontSizePreference,
  applyReduceMotionPreference,
  getPrivacyModePreference,
  useSidebarPreference,
  setSidebarDefaultPreference,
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
  slides: <Presentation size={18}/>, guidelines: <LibraryBig size={18}/>,
  marking: <ClipboardCheck size={18}/>, help: <HelpCircle size={18}/>,
  feedback: <MessageSquareWarning size={18}/>, school: <GraduationCap size={18}/>,
  supervisor: <UserCheck size={18}/>, students: <GraduationCap size={18}/>,
};

// Search only destinations available in this workspace. Use ordinary links
// so opening a tool from the editor preserves unsaved-work protection.
const toolKeywords: Record<string, string> = {
  '/projects': 'proposal report draft files saved reviews',
  '/research-topic-generator': 'title research question',
  '/chapter-work': 'draft section writing',
  '/defence-slides': 'presentation powerpoint defense',
  '/document-analysis': 'upload structure checklist report proposal',
  '/content-improvement': 'edit paragraph',
  '/humanizer': 'phrasing grammar',
  '/plagiarism-checker': 'citations plagiarism references',
  '/guidelines': 'format requirements',
  '/marking-guide': 'rubric practice marks',
  '/getting-started': 'roadmap steps',
  '/feedback': 'contact problem',
  '/manuscript-review': 'student supervisor feedback corrections submissions comments',
  '/settings': 'account privacy preferences',
};

function FindTool({ navigation }: { navigation: ReturnType<typeof workspaceNavigation> }) {
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const tools = navigation.groups.flatMap(group => group.items.map(item => ({
    group: group.label, to: item.to, label: item.label, icon: navigationIcons[item.icon],
  })));
  if (isSupabaseConfigured) tools.push({group:'Projects', to:'/manuscript-review', label:'Supervisor review', icon:<MessagesSquare size={18}/>});
  tools.push({ group: 'Account', to: '/settings', label: 'Settings', icon: <Settings size={18} /> });
  const matches = tools.filter(item => {
    const haystack = [item.label, item.group, toolKeywords[item.to]].join(' ').toLowerCase();
    return terms.every(term => haystack.includes(term));
  });

  return (
    <Dialog onOpenChange={open => { if (!open) setQuery(''); }}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="Find a tool" title="Find a tool"
          className="text-muted-foreground hover:text-primary sm:size-9 md:w-auto md:border md:px-3">
          <Search size={18} aria-hidden="true" />
          <span className="hidden md:inline">Find a tool</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="workspace-chrome top-[6dvh] max-h-[88dvh] translate-y-0 grid-rows-[auto_auto_minmax(0,1fr)] gap-3 overflow-hidden p-4 sm:p-5">
        <DialogHeader>
          <DialogTitle>Find a tool</DialogTitle>
          <DialogDescription className="sr-only">Search the tools in your workspace. Use the arrow keys to move through results.</DialogDescription>
        </DialogHeader>
        <div className="flex min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
          <Search className="shrink-0 text-muted-foreground" size={18} aria-hidden="true" />
          <input ref={input} type="search" aria-label="Search workspace tools" placeholder="Search tools and guides"
            className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none" value={query}
            onChange={event => { setQuery(event.target.value); results.current?.scrollTo(0, 0); }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return;
              const first = results.current?.querySelector('a');
              if (event.key === 'ArrowDown') { event.preventDefault(); first?.focus(); }
              if (event.key === 'Enter' && query.trim()) { event.preventDefault(); first?.click(); }
            }} />
        </div>
        <span role="status" className="sr-only">{matches.length === 1 ? '1 tool found' : matches.length + ' tools found'}</span>
        <ul ref={results} className="min-h-0 space-y-0.5 overflow-y-auto overscroll-contain"
          onKeyDown={event => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            const links = Array.from(event.currentTarget.querySelectorAll('a'));
            const index = links.findIndex(link => link === event.target);
            if (index < 0) return;
            event.preventDefault();
            if (index === 0 && event.key === 'ArrowUp') input.current?.focus();
            else links[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
          }}>
          {matches.map(item => (
            <li key={item.to}>
              <DialogClose asChild>
                <Link to={item.to} className="flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                  <span className="shrink-0 text-primary" aria-hidden="true">{item.icon}</span>{item.label}
                </Link>
              </DialogClose>
            </li>
          ))}
          {!matches.length && <li className="px-3 py-6 text-sm text-muted-foreground">No tools found. Try a shorter search.</li>}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

const NavItem: React.FC<NavItemProps> = ({
  to,
  icon,
  label,
  badge,
  active,
  onClick,
  desktopCollapsed,
}) => {
  const link = (
    <Link
      to={to}
      className={cn(
        "workspace-link",
        desktopCollapsed && "lg:justify-center lg:gap-0 lg:px-2",
        !active && "text-foreground/80 hover:bg-muted hover:text-primary"
      )}
      onClick={onClick}
      aria-label={label}
      aria-current={active ? "page" : undefined}
    >
      <span className="flex w-5 shrink-0 items-center justify-center" aria-hidden="true">
        {icon}
      </span>
      <span
        className={cn(
          "min-w-0 break-words",
          desktopCollapsed && "lg:hidden"
        )}
      >
        {label}
      </span>
      {badge && (
        <span className={cn(
          "ml-auto rounded bg-warning-muted px-2 py-0.5 text-xs font-semibold text-warning-foreground",
          desktopCollapsed && "lg:hidden"
        )}>
          {badge}
        </span>
      )}
    </Link>
  );
  if (!desktopCollapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipPortal>
        <TooltipContent side="right" sideOffset={10} className="workspace-chrome">{label}</TooltipContent>
      </TooltipPortal>
    </Tooltip>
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
  const reviewAlerts = useReviewAlerts(user?.id);
  const unread = reviewAlerts.data?.length ?? 0;
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (headerRef.current && contentRef.current) return observeCssHeight(headerRef.current, contentRef.current, '--workspace-header-height');
  }, []);
  const isDesktopSidebarCollapsed = useSidebarPreference() === 'compact';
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
    const previousFocus = menuTriggerRef.current;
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

  const navigationStack = React.useMemo(() => {
    const stack = readNavigationStack();
    const existingIndex = stack.lastIndexOf(routeKey);
    return existingIndex >= 0 ? stack.slice(0, existingIndex + 1) : [...stack, routeKey];
  }, [routeKey]);
  const backRoute = navigationStack.at(-2)
    || getSameOriginReferrerRoute(routeKey)
    || workspaceBackRoute(location.pathname, location.search, workspaceRole);

  useEffect(() => {
    writeNavigationStack(navigationStack);
  }, [navigationStack]);

  useEffect(() => {
    const syncPreferences = () => {
      applyFontSizePreference();
      applyReduceMotionPreference();
      setPrivacyMode(getPrivacyModePreference());
    };

    syncPreferences();
    window.addEventListener(USER_PREFERENCE_EVENT, syncPreferences);
    window.addEventListener("storage", syncPreferences);

    return () => {
      window.removeEventListener(USER_PREFERENCE_EVENT, syncPreferences);
      window.removeEventListener("storage", syncPreferences);
    };
  }, []);

  const handleGoBack = () => {
    if (!backRoute) return;
    writeNavigationStack(navigationStack.length > 1 ? navigationStack.slice(0, -1) : [backRoute]);
    closeMobileSidebar();
    navigate(backRoute);
  };

  const breadcrumbs = workspaceBreadcrumbs(location.pathname, location.search, workspaceRole);
  const showPrimaryAction = schoolStaff && location.pathname !== homeRoute && !(isSupabaseConfigured && location.pathname==='/manuscript-review');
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
      style={{ '--workspace-nav-width': isDesktopSidebarCollapsed ? '4.75rem' : 'clamp(15rem, 19vw, 17rem)' } as React.CSSProperties}>
      <a href="#workspace-main" className="sr-only fixed left-4 top-3 z-[60] rounded-md bg-card p-3 text-sm font-medium shadow-md focus:not-sr-only" onClick={() => document.getElementById('workspace-main')?.focus()}>Skip to workspace</a>
      {/* Backdrop overlay */}
      {isSidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          tabIndex={-1}
          className="fixed inset-0 z-40 bg-foreground/40 lg:hidden"
          onClick={closeMobileSidebar}
        />
      )}
      
      {/* Sidebar */}
      <TooltipProvider delayDuration={200}>
      <aside id="workspace-navigation" ref={sidebarRef} aria-label="Workspace navigation" role={isSidebarOpen ? 'dialog' : undefined} aria-modal={isSidebarOpen ? true : undefined}
        className={cn(
          "workspace-chrome fixed inset-y-0 left-0 z-50 h-dvh w-80 max-w-[calc(100vw-3rem)] shrink-0 overflow-hidden border-r border-border bg-card text-foreground shadow-lg transition-transform duration-200 ease-out motion-reduce:transition-none lg:sticky lg:top-0 lg:z-20 lg:visible lg:w-[var(--workspace-nav-width)] lg:max-w-none lg:translate-x-0 lg:shadow-none lg:transition-none",
          isSidebarOpen ? "visible translate-x-0" : "invisible -translate-x-full"
        )}
      >
        <div className="flex h-full w-full flex-col pt-[env(safe-area-inset-top)]">
          <div className={cn("flex min-h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-1.5", isDesktopSidebarCollapsed && "lg:justify-center lg:px-3")}>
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
                  isDesktopSidebarCollapsed && "lg:sr-only"
                )}
              />
            </div>
            <Button variant="ghost" size="icon" className="size-11 shrink-0 lg:hidden" onClick={closeMobileSidebar} aria-label="Close navigation" title="Close navigation">
              <X size={20} />
            </Button>
          </div>
          
          <nav aria-label="Main navigation" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 [scrollbar-width:thin]">
            {navigation.groups.map((group, groupIndex) => {
              const optional = group.items.some(item => item.icon === 'guidelines' || item.icon === 'help');
              const current = group.items.some(item => isNavActive(item.to));
              const links = (
                <div className="space-y-0.5">
                  {group.items.map((item) => (
                    <NavItem
                      key={item.to}
                      to={item.to}
                      icon={navigationIcons[item.icon]}
                      label={item.label}
                      active={isNavActive(item.to)}
                      onClick={closeMobileSidebar}
                      desktopCollapsed={isDesktopSidebarCollapsed && !isSidebarOpen}
                    />
                  ))}
                </div>
              );
              return (
                <div key={group.label}>
                  {groupIndex > 0 && <Separator className="my-2 bg-border" />}
                  {optional && (!isDesktopSidebarCollapsed || isSidebarOpen) ? (
                    <details key={String(current)} open={current}>
                      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-md px-3 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-primary focus-visible:ring-2 focus-visible:ring-ring lg:min-h-9 [&::-webkit-details-marker]:hidden">{group.label}<ChevronDown aria-hidden="true" size={16} className="[details[open]_&]:rotate-180" /></summary>
                      {links}
                    </details>
                  ) : (
                    <>
                      <p className={cn("px-3 pb-1 text-xs font-semibold text-muted-foreground", isDesktopSidebarCollapsed && "lg:hidden")}>{group.label}</p>
                      {links}
                    </>
                  )}
                </div>
              );
            })}
          </nav>
          
          <div className="shrink-0 space-y-1 border-t border-border px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            {isSupabaseConfigured && <NavItem to="/manuscript-review" icon={<MessagesSquare size={18} />} label="Supervisor review" active={isNavActive('/manuscript-review')} onClick={closeMobileSidebar} desktopCollapsed={isDesktopSidebarCollapsed && !isSidebarOpen} />}
            <NavItem to="/settings" icon={<Settings size={18} />} label="Settings" active={isNavActive('/settings')} onClick={closeMobileSidebar} desktopCollapsed={isDesktopSidebarCollapsed && !isSidebarOpen} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label="Account menu" title="Account menu" className={cn("flex min-h-12 w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", isDesktopSidebarCollapsed && "lg:justify-center lg:px-0")}>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-warning/30 bg-warning-muted text-xs font-semibold text-warning-foreground">{userInitials}</span>
                  <span className={cn("min-w-0 flex-1", isDesktopSidebarCollapsed && "lg:hidden")}>
                    <span className="block truncate text-sm font-medium">{visibleUserName || 'My account'}</span>
                    <span className="block text-xs text-muted-foreground">{planLabel}</span>
                  </span>
                  <ChevronsUpDown size={15} className={cn("shrink-0 text-muted-foreground", isDesktopSidebarCollapsed && "lg:hidden")} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="workspace-chrome w-60 max-w-[calc(100vw-2rem)]">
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
      </TooltipProvider>
      
      {/* Main content */}
      <div ref={contentRef} className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header ref={headerRef} className="workspace-chrome sticky top-0 z-30 border-b border-border bg-card pt-[env(safe-area-inset-top)] text-foreground">
          <div className="container flex min-h-14 items-center gap-1 py-1.5 max-sm:px-2 sm:gap-2">
            <Button 
              variant="ghost" 
              size="icon" 
              ref={menuTriggerRef}
              className="size-11 shrink-0 text-primary lg:hidden"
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
              className="hidden size-9 shrink-0 text-primary lg:inline-flex"
              onClick={() => setSidebarDefaultPreference(isDesktopSidebarCollapsed ? 'expanded' : 'compact')}
              aria-label={isDesktopSidebarCollapsed ? "Open navigation" : "Collapse navigation"}
              title={isDesktopSidebarCollapsed ? "Open navigation" : "Collapse navigation"}
              aria-expanded={!isDesktopSidebarCollapsed}
              aria-controls="workspace-navigation"
            >
              {isDesktopSidebarCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </Button>
            {backRoute && (
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11 min-w-11 shrink-0 gap-1.5 px-2 text-muted-foreground hover:text-primary sm:min-h-9"
                onClick={handleGoBack}
                aria-label="Go back to previous page"
                title="Go back"
              >
                <ArrowLeft size={16} />
                <span className="hidden sm:inline">Back</span>
              </Button>
            )}

            <div className="min-w-0 flex-1 sm:border-l sm:border-border sm:pl-3">
              <WorkspaceBreadcrumbs items={breadcrumbs}/>
            </div>
            
            <div className="ml-auto flex shrink-0 items-center sm:gap-2">
              <FindTool navigation={navigation} />
              {unread>0 && <Button variant="ghost" size="icon" className="relative size-11 shrink-0 sm:size-9"
                onClick={()=>navigate('/manuscript-review?updates=1')} title="Review notifications" aria-label={unread+' unread review updates'}>
                <Bell size={18}/><span className="absolute right-0 top-0 min-w-4 rounded-full bg-primary px-1 text-[11px] text-primary-foreground">{unread>9?'9+':unread}</span>
              </Button>}
              <Button variant="ghost" size="icon" className="size-11 shrink-0 text-muted-foreground sm:size-9" onClick={() => reportProblem()} aria-label="Report a problem" title="Report a problem"><MessageSquareWarning size={18} /></Button>
              {showPrimaryAction && (
                <Button
                  variant="default"
                  size="sm"
                  className="size-11 gap-2 p-0 sm:size-9 md:w-auto md:px-3"
                  aria-label={primaryActionLabel}
                  title={primaryActionLabel}
                  onClick={() => navigate(primaryActionRoute)}
                >
                  {schoolAdmin ? <GraduationCap size={15} /> : schoolSupervisor ? <UserCheck size={15} /> : schoolStudent ? <FileCheck2 size={15} /> : <Plus size={15} />}
                  <span className="hidden md:inline">{primaryActionLabel}</span>
                </Button>
              )}
            </div>
          </div>
        </header>
        <PreparedDownloadRegion />
        
        {/* Main */}
        {!isSupabaseConfigured && schoolStaff && (/^\/(school-dashboard|student-workspace|supervisor-dashboard|supervisor-students)/.test(location.pathname) || location.pathname === '/getting-started') && (
          <div role="status" className="border-b border-warning/30 bg-warning-muted px-4 py-3 text-sm text-warning-foreground">
            <div className="container"><strong>Local demonstration.</strong> Candidate records, submissions and comments stay in this browser and are not sent to other accounts. Use test information only.</div>
          </div>
        )}
        <main id="workspace-main" tabIndex={-1} className="min-w-0 flex-1 scroll-mt-20 outline-none">
          {children}
        </main>
        
        {/* Footer */}
        <footer className="workspace-chrome border-t border-border bg-card py-4">
            <div className="container flex flex-col gap-3 text-sm text-muted-foreground xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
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
              <p>Copyright {new Date().getFullYear()} UHPAB Study.</p>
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
