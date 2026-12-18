import { useSyncExternalStore } from "react";

export const USER_PREFERENCE_EVENT = "uhpab:user-preferences-changed";

export const FONT_SIZE_KEY = "uhpab-font-size";
export const DEFAULT_PROJECT_TYPE_KEY = "uhpab-default-project-type";
export const REDUCE_MOTION_KEY = "uhpab-reduce-motion";
export const PRIVACY_MODE_KEY = "uhpab-privacy-mode";
export const SIDEBAR_DEFAULT_KEY = "uhpab-sidebar-default";

export type FontSize = "small" | "medium" | "large";
export type PreferredProjectType = "proposal" | "report";
export type SidebarDefault = "compact" | "expanded";

export const fontSizePixels: Record<FontSize, string> = {
  small: "15px",
  medium: "16px",
  large: "18px",
};

const readStoredValue = (key: string) => {
  if (typeof window === "undefined") return null;

  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeStoredValue = (key: string, value: string) => {
  if (typeof window === "undefined") return false;

  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    // Preference changes should not break the page if browser storage is unavailable.
    return false;
  }
};

export const emitUserPreferenceChange = (key: string) => {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(USER_PREFERENCE_EVENT, { detail: { key } }));
};

export const getFontSizePreference = (): FontSize => {
  const stored = readStoredValue(FONT_SIZE_KEY);
  return stored === "small" || stored === "large" ? stored : "medium";
};

export const setFontSizePreference = (value: FontSize) => {
  const saved = writeStoredValue(FONT_SIZE_KEY, value);
  applyFontSizePreference(value);
  emitUserPreferenceChange(FONT_SIZE_KEY);
  return saved;
};

export const applyFontSizePreference = (value = getFontSizePreference()) => {
  if (typeof document === "undefined") return;
  document.documentElement.style.fontSize = fontSizePixels[value];
};

export const getPreferredProjectType = (): PreferredProjectType => {
  const stored = readStoredValue(DEFAULT_PROJECT_TYPE_KEY);
  return stored === "report" ? "report" : "proposal";
};

export const setPreferredProjectType = (value: PreferredProjectType) => {
  const saved = writeStoredValue(DEFAULT_PROJECT_TYPE_KEY, value);
  emitUserPreferenceChange(DEFAULT_PROJECT_TYPE_KEY);
  return saved;
};

export const getReduceMotionPreference = () => readStoredValue(REDUCE_MOTION_KEY) === "true";

export const setReduceMotionPreference = (enabled: boolean) => {
  const saved = writeStoredValue(REDUCE_MOTION_KEY, String(enabled));
  applyReduceMotionPreference(enabled);
  emitUserPreferenceChange(REDUCE_MOTION_KEY);
  return saved;
};

export const applyReduceMotionPreference = (enabled = getReduceMotionPreference()) => {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("uhpab-reduce-motion", enabled);
};

export const getPrivacyModePreference = () => readStoredValue(PRIVACY_MODE_KEY) === "true";

export const setPrivacyModePreference = (enabled: boolean) => {
  const saved = writeStoredValue(PRIVACY_MODE_KEY, String(enabled));
  emitUserPreferenceChange(PRIVACY_MODE_KEY);
  return saved;
};

const wideWorkspace = "(min-width: 1280px)";
let temporarySidebar: SidebarDefault | undefined;

export const getSidebarDefaultPreference = (): SidebarDefault => {
  const stored = temporarySidebar ?? readStoredValue(SIDEBAR_DEFAULT_KEY);
  if (stored === "expanded" || stored === "compact") return stored;
  return typeof window !== "undefined" && window.matchMedia?.(wideWorkspace).matches
    ? "expanded" : "compact";
};

// Settings and the header toggle represent the same preference. Follow the
// viewport until a student picks a layout, including after a storage reset.
function subscribeSidebar(change: () => void) {
  const wide = window.matchMedia(wideWorkspace);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== SIDEBAR_DEFAULT_KEY) return;
    temporarySidebar = undefined;
    change();
  };
  wide.addEventListener("change", change);
  window.addEventListener(USER_PREFERENCE_EVENT, change);
  window.addEventListener("storage", onStorage);
  return () => {
    wide.removeEventListener("change", change);
    window.removeEventListener(USER_PREFERENCE_EVENT, change);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSidebarPreference(): SidebarDefault {
  return useSyncExternalStore(subscribeSidebar, getSidebarDefaultPreference, getSidebarDefaultPreference);
}

export const setSidebarDefaultPreference = (value: SidebarDefault) => {
  const saved = writeStoredValue(SIDEBAR_DEFAULT_KEY, value);
  temporarySidebar = saved ? undefined : value;
  emitUserPreferenceChange(SIDEBAR_DEFAULT_KEY);
  return saved;
};
