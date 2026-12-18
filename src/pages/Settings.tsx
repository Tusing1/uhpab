import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Accessibility,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  EyeOff,
  FileQuestion,
  FolderPlus,
  HardDrive,
  HelpCircle,
  KeyRound,
  Loader2,
  Monitor,
  PanelLeftOpen,
  RefreshCw,
  ShieldCheck,
  User,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { WorkspacePage, WorkspacePageHeader } from "@/components/workspace/WorkspacePage";
import {
  WorkspaceMetric,
  WorkspaceStatusNote,
  WorkspaceInputField,
} from "@/components/workspace/WorkspaceWorkflow";
import { useAuth } from "@/contexts/AuthContext";
import ResearchKeySettings from '@/components/research/ResearchKeySettings';
import {
  downloadWorkspaceBackup,
  getStoredReviewCount,
  getWorkspaceStorageSummary,
  type WorkspaceStorageSummary,
} from "@/lib/researchWorkspaceBackup";
import {
  getFontSizePreference,
  getPreferredProjectType,
  getPrivacyModePreference,
  getReduceMotionPreference,
  useSidebarPreference,
  setFontSizePreference,
  setPreferredProjectType as savePreferredProjectType,
  setPrivacyModePreference,
  setReduceMotionPreference,
  setSidebarDefaultPreference,
  type FontSize,
  type PreferredProjectType,
  type SidebarDefault,
} from "@/lib/userPreferences";

type SettingsSectionProps = {
  id: string;
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
};

type PreferenceRowProps = {
  controlId: string;
  label: string;
  description: string;
  children: ReactNode;
};

const formatBytes = (bytes: number | null) => {
  if (bytes === null) return "Not available";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const SettingsSection = ({
  id,
  icon,
  title,
  description,
  children,
}: SettingsSectionProps) => (
  <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 border-t py-6">
    <div className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-primary/10 text-primary">
          {icon}
        </span>
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-lg font-semibold">{title}</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
        </div>
      </div>
    </div>
    <div className="mt-6">{children}</div>
  </section>
);

const PreferenceRow = ({ controlId, label, description, children }: PreferenceRowProps) => (
  <div className="flex flex-col gap-3 border-t pt-5 first:border-t-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
    <div className="min-w-0">
      <Label htmlFor={controlId} className="font-medium">{label}</Label>
      <p id={`${controlId}-description`} className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
    </div>
    <div className="w-full sm:w-auto sm:min-w-[220px]">{children}</div>
  </div>
);

const Settings = () => {
  const { user, school, isPremium } = useAuth();
  const { theme, setTheme } = useTheme();
  const [fontSize, setFontSize] = useState<FontSize>(() => getFontSizePreference());
  const [preferredProjectType, setPreferredProjectTypeState] =
    useState<PreferredProjectType>(() => getPreferredProjectType());
  const sidebarDefault = useSidebarPreference();
  const [privacyMode, setPrivacyModeState] = useState(() => getPrivacyModePreference());
  const [reduceMotion, setReduceMotionState] = useState(() => getReduceMotionPreference());
  const [storageSummary, setStorageSummary] = useState<WorkspaceStorageSummary | null>(null);
  const [isCheckingStorage, setIsCheckingStorage] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [hasSavedGeminiApiKey, setHasSavedGeminiApiKey] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [preferenceNotice, setPreferenceNotice] = useState<boolean | null>(null);
  const [backupNotice, setBackupNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const storageRequest = useRef(0);

  const htin = user?.htin || user?.studentId || "";
  const schoolName = user?.schoolName || school?.name || "";
  const schoolLocation = user?.schoolLocation || school?.location || "";
  const hasPremiumAccess = isPremium();
  const userId = user?.id || "guest";
  const currentPlanLabel =
    user?.role?.startsWith('school-')
      ? "School plan"
      : hasPremiumAccess
        ? "Premium"
        : "Free tier";

  const refreshStorageSummary = useCallback(async (notify = false) => {
    const request = ++storageRequest.current;
    setIsCheckingStorage(true);
    setStorageError('');
    try {
      const summary = await getWorkspaceStorageSummary(userId);
      if (request !== storageRequest.current) return;
      setStorageSummary(summary);
      if (notify) toast.success("Stored work checked");
    } catch (error) {
      if (request !== storageRequest.current) return;
      console.error("Could not inspect workspace storage", error);
      setStorageError('Stored work could not be checked. Your saved data has not been changed. Try checking again.');
      toast.error("Stored work could not be checked");
    } finally {
      if (request === storageRequest.current) setIsCheckingStorage(false);
    }
  }, [userId]);

  const invalidateStorageRequests = useCallback(() => { storageRequest.current++; }, []);

  useEffect(() => {
    setStorageSummary(null);
    void refreshStorageSummary();
    return invalidateStorageRequests;
  }, [refreshStorageSummary, invalidateStorageRequests]);


  const handleFontSizeChange = (value: string) => {
    const nextValue = value as FontSize;
    setFontSize(nextValue);
    setPreferenceNotice(setFontSizePreference(nextValue));
  };

  const handleProjectTypeChange = (value: string) => {
    const nextValue = value as PreferredProjectType;
    setPreferredProjectTypeState(nextValue);
    setPreferenceNotice(savePreferredProjectType(nextValue));
  };

  const handleSidebarDefaultChange = (value: string) => {
    const nextValue = value as SidebarDefault;
    setPreferenceNotice(setSidebarDefaultPreference(nextValue));
  };

  const handlePrivacyModeChange = (enabled: boolean) => {
    setPrivacyModeState(enabled);
    setPreferenceNotice(setPrivacyModePreference(enabled));
  };

  const handleReduceMotionChange = (enabled: boolean) => {
    setReduceMotionState(enabled);
    setPreferenceNotice(setReduceMotionPreference(enabled));
  };

  const downloadBackup = async () => {
    const toastId = toast.loading("Preparing workspace backup");
    setIsDownloading(true);
    setBackupNotice(null);
    try {
      await downloadWorkspaceBackup(userId, user?.email);
      toast.success("Backup download started", { id: toastId });
      setBackupNotice({ ok: true, message: 'Your browser has been asked to download the backup. Keep it in a secure place.' });
    } catch (error) {
      console.error("Workspace backup failed", error);
      toast.error("Your workspace backup could not be prepared", { id: toastId });
      setBackupNotice({ ok: false, message: 'Your workspace backup could not be prepared. Your saved work has not been changed; try again.' });
    } finally {
      setIsDownloading(false);
    }
  };


  const reviewCount = storageSummary ? getStoredReviewCount(storageSummary) : 0;
  const settingsLinks = [
    {
      href: "#account",
      label: "Account details",
      detail: "Profile, school, and plan",
      icon: <User className="h-4 w-4" />,
    },
    {
      href: "#display",
      label: "Display",
      detail: "Theme, text, motion",
      icon: <Monitor className="h-4 w-4" />,
    },
    {
      href: "#ai",
      label: "Research keys",
      detail: "Optional Google AI Studio keys",
      icon: <KeyRound className="h-4 w-4" />,
    },
    {
      href: "#workspace",
      label: "Workspace defaults",
      detail: "Projects and sidebar",
      icon: <PanelLeftOpen className="h-4 w-4" />,
    },
    {
      href: "#data",
      label: "Saved data",
      detail: "Storage and backup",
      icon: <Database className="h-4 w-4" />,
    },
    {
      href: "#help",
      label: "Help",
      detail: "Guides and support",
      icon: <HelpCircle className="h-4 w-4" />,
    },
  ];

  return (
    <DashboardLayout>
      <WorkspacePage width="wide" className="space-y-6">
        <WorkspacePageHeader
          eyebrow="Workspace preferences"
          tone="neutral"
          icon={<User size={14} />}
          title="Settings"
          description="Account details, display preferences and saved work."
          aside={
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <User size={18} />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {privacyMode ? "Private workspace" : user?.name || "Research user"}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">
                    {privacyMode ? "Account details hidden" : user?.email || "No email shown"}
                  </p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border bg-muted/35 p-3">
                  <p className="text-xs text-muted-foreground">Plan</p>
                  <p className="mt-1 font-semibold">{currentPlanLabel}</p>
                </div>
                <div className="rounded-lg border bg-muted/35 p-3">
                  <p className="text-xs text-muted-foreground">Saved reviews</p>
                  <p className="mt-1 font-semibold">{storageError ? 'Unavailable' : storageSummary ? reviewCount : "Checking"}</p>
                </div>
              </div>
            </div>
          }
        />

        {preferenceNotice !== null && <WorkspaceStatusNote tone={preferenceNotice ? 'success' : 'warning'} title={preferenceNotice ? 'Preference saved on this device' : 'Applied for this visit only'} description={preferenceNotice ? 'This browser will keep the new setting.' : 'This browser could not keep the setting. Check it again when you return.'}/>}

        <nav className="grid grid-cols-2 gap-1 rounded-2xl border bg-card p-2 sm:grid-cols-3 xl:grid-cols-6" aria-label="Settings sections">
          {settingsLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-muted/45 px-2 py-2 text-sm font-medium leading-tight hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="shrink-0 text-primary" aria-hidden="true">
                {item.icon}
              </span>
              <span className="min-w-0">
                {item.label}
              </span>
            </a>
          ))}
        </nav>

        <SettingsSection
          id="account"
          icon={<User className="h-5 w-5" />}
          title="Account details"
          description="These details are used when the app prepares title pages, declarations, approvals, and school forms."
        >
          <div className="grid gap-4 md:grid-cols-2">
            {privacyMode ? (
              <div className="rounded-lg border bg-muted/30 p-4 text-sm md:col-span-2">
                <p className="font-medium">Privacy screen is on</p>
                <p className="mt-1 text-muted-foreground">Your name, email, HTIN, course and school are hidden here. Documents and exports still include their original details.</p>
                <a href="#privacyMode" className="mt-2 inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">Go to privacy settings</a>
              </div>
            ) : (
              <>
                <WorkspaceInputField id="name" label="Name" value={user?.name || ""} readOnly />
                <WorkspaceInputField id="email" label="Email" type="email" value={user?.email || ""} readOnly />
                <WorkspaceInputField id="htin" label="HTIN number" value={htin} readOnly placeholder="Added during registration" />
                <WorkspaceInputField id="className" label="Class / course" value={user?.className || ""} readOnly placeholder="Added during registration" />
                <div className="grid gap-2 md:col-span-2">
                  <WorkspaceInputField
                    id="schoolName"
                    label="School"
                    value={schoolName}
                    readOnly
                    placeholder="Choose a school during registration"
                  />
                </div>
                {schoolLocation && (
                  <div className="grid gap-2 md:col-span-2">
                    <WorkspaceInputField id="schoolLocation" label="School location" value={schoolLocation} readOnly />
                  </div>
                )}
              </>
            )}
            <div className="flex flex-col items-start gap-4 border-t pt-5 md:col-span-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Label>Current plan</Label>
                <div className="mt-1 flex items-center gap-2">
                  <span className="font-semibold">{currentPlanLabel}</span>
                  <Badge variant={hasPremiumAccess ? "default" : "secondary"}>
                    {hasPremiumAccess ? "Active" : "Current plan"}
                  </Badge>
                </div>
              </div>
              {!hasPremiumAccess && !user?.role?.startsWith('school-') && (
                <Button asChild>
                  <Link to="/premium">View plan details</Link>
                </Button>
              )}
            </div>
          </div>
        </SettingsSection>

        <SettingsSection
          id="display"
          icon={<Accessibility className="h-5 w-5" />}
          title="Display and accessibility"
          description="Choose how the app looks and feels on this device."
        >
          <div className="space-y-5">
            <PreferenceRow controlId="theme" label="Screen theme" description="Use a light screen, dark screen, or follow the device setting.">
              <Select value={theme || "system"} onValueChange={value => { setTheme(value); setPreferenceNotice(null); }}>
                <SelectTrigger id="theme" aria-describedby="theme-description" className="min-h-11 w-full border-foreground/35 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="light">Light</SelectItem>
                  <SelectItem value="dark">Dark</SelectItem>
                  <SelectItem value="system">System</SelectItem>
                </SelectContent>
              </Select>
            </PreferenceRow>
            <PreferenceRow controlId="fontSize" label="Text size" description="Make labels, buttons, and report text easier to read.">
              <Select value={fontSize} onValueChange={handleFontSizeChange}>
                <SelectTrigger id="fontSize" aria-describedby="fontSize-description" className="min-h-11 w-full border-foreground/35 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="small">Small</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="large">Large</SelectItem>
                </SelectContent>
              </Select>
            </PreferenceRow>
            <PreferenceRow controlId="reduceMotion" label="Reduce animation" description="Use calmer screen changes and shorter movement effects.">
              <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2">
                <span className="text-sm font-medium">{reduceMotion ? "On" : "Off"}</span>
                <Switch
                  id="reduceMotion"
                  checked={reduceMotion}
                  onCheckedChange={handleReduceMotionChange}
                  aria-describedby="reduceMotion-description"
                />
              </div>
            </PreferenceRow>
            <PreferenceRow controlId="privacyMode" label="Privacy screen" description="Hide your account details in Settings and your identity in the sidebar. Your documents and exports keep their original details.">
              <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                  {privacyMode ? "Hidden" : "Shown"}
                </span>
                <Switch
                  id="privacyMode"
                  checked={privacyMode}
                  onCheckedChange={handlePrivacyModeChange}
                  aria-describedby="privacyMode-description"
                />
              </div>
            </PreferenceRow>
          </div>
        </SettingsSection>

        <SettingsSection
          id="ai"
          icon={<KeyRound className="h-5 w-5" />}
          title="Research keys (optional)"
          description={hasSavedGeminiApiKey
            ? "Manage your Google AI Studio keys for Advanced Researcher."
            : "You can use your own Google AI Studio key with Advanced Researcher."}
        >
          <details className="rounded-lg border">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-primary">Manage optional research keys</summary>
            <div className="border-t p-4">
              <ResearchKeySettings userId={userId} onStatus={setHasSavedGeminiApiKey}/>
            </div>
          </details>
        </SettingsSection>

        <SettingsSection
          id="workspace"
          icon={<PanelLeftOpen className="h-5 w-5" />}
          title="Workspace defaults"
          description="Set the starting choices the app should use when you open common work areas."
        >
          <div className="space-y-5">
            <PreferenceRow controlId="preferredProjectType" label="Default new project type" description="Choose the option that should already be selected when you create a project.">
              <Select value={preferredProjectType} onValueChange={handleProjectTypeChange}>
                <SelectTrigger id="preferredProjectType" aria-describedby="preferredProjectType-description" className="min-h-11 w-full border-foreground/35 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="proposal">Research proposal</SelectItem>
                  <SelectItem value="report">Final report</SelectItem>
                </SelectContent>
              </Select>
            </PreferenceRow>
            <PreferenceRow controlId="sidebarDefault" label="Sidebar start" description="Choose whether the side navigation starts with icons only or full labels.">
              <Select value={sidebarDefault} onValueChange={handleSidebarDefaultChange}>
                <SelectTrigger id="sidebarDefault" aria-describedby="sidebarDefault-description" className="min-h-11 w-full border-foreground/35 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="compact">Compact icons</SelectItem>
                  <SelectItem value="expanded">Full labels</SelectItem>
                </SelectContent>
              </Select>
            </PreferenceRow>
            <WorkspaceStatusNote
              tone="info"
              icon={<FolderPlus className="h-4 w-4" />}
              title="Saved on this device"
              description="These defaults stay in this browser. Another computer can have different settings."
            />
          </div>
        </SettingsSection>

        <SettingsSection
          id="data"
          icon={<Database className="h-5 w-5" />}
          title="Saved research data"
          description="Check what has been saved in this browser and download a backup for your records."
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <Badge variant="outline" className="w-fit gap-1.5 border-success/25 bg-success-muted text-success">
              <ShieldCheck className="h-3.5 w-3.5" />
              Local device storage
            </Badge>
          </div>

          {storageError && <WorkspaceStatusNote className="mt-5" tone="danger" title="Stored work not checked" description={storageError}/>}
          {backupNotice && <WorkspaceStatusNote className="mt-5" tone={backupNotice.ok ? 'success' : 'danger'} title={backupNotice.ok ? 'Backup download started' : 'Backup not prepared'} description={backupNotice.message}/>}

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <WorkspaceMetric
              label="Projects"
              value={storageError ? 'Unavailable' : storageSummary?.projects ?? "Checking"}
              detail="Research workspaces"
              tone="info"
            />
            <WorkspaceMetric
              label="Saved reviews"
              value={storageError ? 'Unavailable' : storageSummary ? reviewCount : "Checking"}
              detail="Tool results in this browser"
              tone="success"
            />
            <WorkspaceMetric
              label="Browser storage used"
              value={storageError ? 'Unavailable' : formatBytes(storageSummary?.usedBytes ?? null)}
              detail="Estimated local storage"
              tone="warning"
            />
          </div>

          <WorkspaceStatusNote
            tone="warning"
            icon={<HardDrive className="h-4 w-4" />}
            title="Keep original documents"
            description="The backup includes project text and review results. Original PDF and DOCX uploads are not embedded, so keep the files separately."
            className="mt-6"
          />

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button className="h-auto min-h-11 whitespace-normal gap-2" onClick={downloadBackup} disabled={isDownloading}>
              {isDownloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {isDownloading ? "Preparing backup" : "Download workspace backup"}
            </Button>
            <Button
              variant="outline"
              className="h-auto min-h-11 whitespace-normal gap-2"
              onClick={() => void refreshStorageSummary(true)}
              disabled={isCheckingStorage}
            >
              {isCheckingStorage ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Check stored work
            </Button>
          </div>
          <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
            <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Workspace backups are JSON files that can be inspected later or used during future import work.
          </p>
        </SettingsSection>

        <SettingsSection
          id="help"
          icon={<HelpCircle className="h-5 w-5" />}
          title="Help and guidance"
          description="Jump to the pages students most often need when they are unsure what to do next."
        >
          <div className="grid min-w-0 gap-3 md:grid-cols-3">
            <Button variant="outline" className="h-auto min-w-0 justify-start whitespace-normal gap-3 p-4 text-left" asChild>
              <Link to="/getting-started">
                <HelpCircle className="h-5 w-5 shrink-0 text-primary" />
                <span className="min-w-0 break-words">
                  <span className="block font-medium">Start here</span>
                  <span className="block text-sm text-muted-foreground">See the step-by-step guide</span>
                </span>
              </Link>
            </Button>
            <Button variant="outline" className="h-auto min-w-0 justify-start whitespace-normal gap-3 p-4 text-left" asChild>
              <Link to="/guidelines">
                <BookOpen className="h-5 w-5 shrink-0 text-primary" />
                <span className="min-w-0 break-words">
                  <span className="block font-medium">UHPAB guide</span>
                  <span className="block text-sm text-muted-foreground">Check structure and format</span>
                </span>
              </Link>
            </Button>
            <Button variant="outline" className="h-auto min-w-0 justify-start whitespace-normal gap-3 p-4 text-left" asChild>
              <Link to="/document-analysis">
                <FileQuestion className="h-5 w-5 shrink-0 text-primary" />
                <span className="min-w-0 break-words">
                  <span className="block font-medium">Check my document</span>
                  <span className="block text-sm text-muted-foreground">Find missing parts before submission</span>
                </span>
              </Link>
            </Button>
          </div>
          <div className="mt-6 flex items-center gap-2 border-t pt-5 text-sm text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-success" />
            The app currently supports English research documents.
          </div>
        </SettingsSection>
      </WorkspacePage>
    </DashboardLayout>
  );
};

export default Settings;
