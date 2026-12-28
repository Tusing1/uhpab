import { clearSessionCopies, clearRunCopies } from '@/lib/sectionRecovery';
import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import type { User as SupabaseUser } from "@supabase/supabase-js";

import { findSchoolById } from "@/data/schools";
import { supabase } from "@/integrations/supabase/client";
import { getKeyOwner, setKeyOwner, setBrowserGeminiApiKey } from "@/lib/aiKeys";
import { loadResearchKeys } from '@/lib/researchKeys';
import { toCloudFallbackUser as toAppUser } from '@/lib/cloudAccount';
import { createCloudAuthSession } from '@/lib/cloudAuthSession';
import { authLink, emailDestination } from '@/lib/loginReturnPath';
import { clearPreparedDownloads } from '@/lib/download';
import { isDemoAuthEnabled, isSupabaseConfigured } from "@/lib/runtimeConfig";
import { School, User, UserRole } from "@/types";

type StudentRegistrationProfile = {
  schoolId: string;
  className: string;
  htin: string;
  returnTo?: string;
  researchTopic?: string;
};

type DemoUser = User & { password: string };

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string, profile: StudentRegistrationProfile) => Promise<{ needsEmailConfirmation: boolean }>;
  registerSchool: (email: string, password: string, schoolId: string, schoolName?: string, studentLimit?: number) => Promise<void>;
  logout: () => Promise<void>;
  isPremium: () => boolean;
  isSchoolAdmin: () => boolean;
  isSchoolSupervisor: () => boolean;
  isSchoolStudent: () => boolean;
  school: School | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const customSchoolPrefix = "custom-school:";
const userStorageKey = "uhpabUser";
const legacyUserStorageKey = "unmebUser";
const localDemoUsersKey = "uhpabDemoUsers";

const roleValues: UserRole[] = ["free", "premium", "school-admin", "school-supervisor", "school-student"];

const seededDemoUsers: DemoUser[] = [
  {
    id: "1",
    email: "demo@uhpab.edu",
    password: "password",
    name: "Demo User",
    role: "free",
    studentId: "UHPAB12345",
    htin: "UHPAB12345",
    className: "Diploma in Nursing",
    researchTopic: "Factors Associated with Uptake of Cervical Cancer Screening Among Women of Reproductive Age at Kampala Hospital",
    schoolName: "Kampala Nursing School",
    schoolId: "school1",
    schoolLocation: "Kampala Capital City",
  },
  {
    id: "2",
    email: "premium@uhpab.edu",
    password: "password",
    name: "Premium User",
    role: "premium",
    studentId: "UHPAB67890",
  },
  {
    id: "3",
    email: "school@example.edu",
    password: "password",
    name: "School Admin",
    role: "school-admin",
    schoolId: "school1",
    schoolName: "Kampala Nursing School",
    schoolLocation: "Kampala Capital City",
  },
  {
    id: "4",
    email: "akello@school.example",
    password: "password",
    name: "Sr. Akello",
    role: "school-supervisor",
    schoolId: "school1",
    schoolName: "Kampala Nursing School",
    schoolLocation: "Kampala Capital City",
    supervisorId: "sup-akello",
    supervisorName: "Sr. Akello",
  },
  {
    id: "5",
    email: "anitah@student.example",
    password: "password",
    name: "Anitah N.",
    role: "school-student",
    studentId: "school1-stu-001",
    htin: "UHPAB/24/DN/001",
    className: "Diploma Nursing - Year 3",
    researchTopic: "Knowledge and attitude towards cervical cancer screening among women attending ANC",
    schoolId: "school1",
    schoolName: "Kampala Nursing School",
    schoolLocation: "Kampala Capital City",
  },
];

const getCustomSchoolName = (schoolValue?: string) =>
  schoolValue?.startsWith(customSchoolPrefix) ? schoolValue.replace(customSchoolPrefix, "").trim() : "";

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const isUserRole = (role: unknown): role is UserRole =>
  typeof role === "string" && roleValues.includes(role as UserRole);

const readStoredDemoUsers = (): DemoUser[] => {
  try {
    const stored = window.localStorage.getItem(localDemoUsersKey);
    return stored ? (JSON.parse(stored) as DemoUser[]) : [];
  } catch {
    return [];
  }
};

const getDemoUsers = () => [...seededDemoUsers, ...readStoredDemoUsers()];

const saveDemoUser = (user: DemoUser) => {
  const storedUsers = readStoredDemoUsers().filter((storedUser) => normalizeEmail(storedUser.email) !== normalizeEmail(user.email));
  window.localStorage.setItem(localDemoUsersKey, JSON.stringify([...storedUsers, user]));
};

const resolveSchool = (appUser: User | null): School | null => {
  if (!appUser?.schoolId) return null;

  const officialSchool = findSchoolById(appUser.schoolId);
  if (officialSchool) {
    return {
      id: officialSchool.id,
      name: officialSchool.name,
      email: appUser.email,
      location: officialSchool.location,
      category: officialSchool.categoryLabel,
      subscriptionTier: appUser.role === "school-admin" || appUser.role === "school-supervisor" ? "standard" : "basic",
      studentLimit: appUser.role === "school-admin" || appUser.role === "school-supervisor" ? 250 : 50,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  if (appUser.schoolName) {
    return {
      id: appUser.schoolId,
      name: appUser.schoolName,
      email: appUser.email,
      location: appUser.schoolLocation,
      category: "Health training institution",
      subscriptionTier: appUser.role === "school-admin" || appUser.role === "school-supervisor" ? "standard" : "basic",
      studentLimit: appUser.role === "school-admin" || appUser.role === "school-supervisor" ? 250 : 50,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  return null;
};

const toAppUserWithProfile = async (supabaseUser: SupabaseUser, isCurrent: () => boolean): Promise<User> => {
  const fallbackUser = toAppUser(supabaseUser);

  if (!supabase || !isCurrent()) return fallbackUser;

  const { data, error } = await supabase
    .from("profiles")
    .select("name, role, htin, class_name, research_topic, school_id, school_name, school_location, gemini_api_key")
    .eq("id", supabaseUser.id)
    .maybeSingle()
    .then(result => result, () => ({ data: null, error: true }));

  if (!isCurrent() || getKeyOwner() !== supabaseUser.id) return fallbackUser;
  if (error || !data) {
    try { await loadResearchKeys(supabaseUser.id); } catch { /* No prior account's key is retained. */ }
    return fallbackUser;
  }

  try { await loadResearchKeys(supabaseUser.id, data.gemini_api_key || ''); }
  catch { /* Optional research tools must not prevent sign-in. */ }

  const role = isUserRole(data.role) ? data.role : fallbackUser.role;
  // Membership selects the workspace, never the billing tier or server permissions.
  const membership = data.school_id ? await supabase.from("school_memberships")
    .select("role").eq("school_id", data.school_id).eq("user_id", supabaseUser.id)
    .maybeSingle().then(result => result.data?.role, () => undefined) : undefined;
  if (!isCurrent()) return fallbackUser;

  return {
    ...fallbackUser,
    schoolMembership: membership,
    name: data.name || fallbackUser.name,
    role,
    studentId: data.htin || fallbackUser.studentId,
    htin: data.htin || fallbackUser.htin,
    className: data.class_name || fallbackUser.className,
    researchTopic: data.research_topic || fallbackUser.researchTopic,
    schoolId: data.school_id || undefined,
    schoolName: data.school_name || fallbackUser.schoolName,
    schoolLocation: data.school_location || fallbackUser.schoolLocation,
  };
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [school, setSchool] = useState<School | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const authAction = useRef(0);
  const authEvent = useRef(0);
  const signingOut = useRef(false);
  const pendingAuthRequest = useRef<Promise<unknown> | null>(null);
  const downloadOwner = useRef<string | null>(null);

  const runAuthRequest = async <T,>(request: () => Promise<T>): Promise<T> => {
    if (pendingAuthRequest.current) throw new Error('Another sign-in request is still finishing. Please wait.');
    const promise = request();
    pendingAuthRequest.current = promise;
    try { return await promise; }
    finally { if (pendingAuthRequest.current === promise) pendingAuthRequest.current = null; }
  };

  const applyUser = (nextUser: User | null, persist = true) => {
    const nextOwner = nextUser?.id || null;
    if(downloadOwner.current&&downloadOwner.current!==nextOwner){
      try{clearRunCopies(window.sessionStorage)}catch{ /* Storage may be blocked. */ }
    }
    if (!nextOwner || downloadOwner.current !== nextOwner) clearPreparedDownloads();
    downloadOwner.current = nextOwner;
    setUser(nextUser);
    setSchool(resolveSchool(nextUser));

    if (!persist) return;
    try {
      if (nextUser) window.localStorage.setItem(userStorageKey, JSON.stringify(nextUser));
      else window.localStorage.removeItem(userStorageKey);
      window.localStorage.removeItem(legacyUserStorageKey);
    } catch { /* A blocked browser cache must not prevent sign-in or sign-out. */ }
  };

  const cloudSession = useRef<ReturnType<typeof createCloudAuthSession> | null>(null);
  if (!cloudSession.current) cloudSession.current = createCloudAuthSession({
    loadUser: toAppUserWithProfile,
    setOwner: owner => {
      if (owner && getKeyOwner() !== owner) setIsLoading(true);
      setKeyOwner(owner);
      if (!owner) setBrowserGeminiApiKey('');
    },
    setUser: nextUser => applyUser(nextUser, false),
    setReady: () => setIsLoading(false),
  });

  useEffect(() => {
    const session = cloudSession.current!;
    session.start();
    setIsLoading(true);

    const loadStoredDemoSession = () => {
      if (!isDemoAuthEnabled) {
        applyUser(null);
        return;
      }

      try {
        const storedUser = window.localStorage.getItem(userStorageKey) || window.localStorage.getItem(legacyUserStorageKey);
        if (!storedUser) { applyUser(null); return; }
        applyUser(JSON.parse(storedUser) as User);
      } catch {
        applyUser(null);
      }
    };

    if (supabase) {
      try {
        window.localStorage.removeItem(userStorageKey);
        window.localStorage.removeItem(legacyUserStorageKey);
      } catch { /* Cloud identity never comes from this optional display cache. */ }
      // INITIAL_SESSION also covers reloads, without a getSession/subscription gap.
      const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        authEvent.current++;
        void session.accept(nextSession?.user || null);
      });
      return () => { session.cancel(); data.subscription.unsubscribe(); };
    }
    loadStoredDemoSession();
    setIsLoading(false);
    return () => session.cancel();
  }, []);

  const login = async (email: string, password: string) => {
    if (signingOut.current) throw new Error('Sign-out is still finishing. Please try again shortly.');
    const action = ++authAction.current;
    const event = authEvent.current;
    cloudSession.current!.allowSignIn();
    setIsLoading(true);
    const normalizedEmail = normalizeEmail(email);

    try {
      if (supabase) {
        const { data, error } = await runAuthRequest(() => supabase!.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        }));

        if (!error && data.user) {
          if (action !== authAction.current || (event !== authEvent.current && cloudSession.current!.getOwner() !== data.user.id)) return;
          await cloudSession.current!.accept(data.user);
          return;
        }

        if (!isDemoAuthEnabled) {
          throw new Error(error?.message || "Invalid email or password");
        }
      }

      if (!isDemoAuthEnabled) {
        throw new Error("Authentication is not configured for this deployment.");
      }

      const foundUser = getDemoUsers().find(
        (demoUser) => normalizeEmail(demoUser.email) === normalizedEmail && demoUser.password === password,
      );

      if (!foundUser) {
        throw new Error(
          isSupabaseConfigured
            ? "Invalid email or password"
            : "Demo login is disabled. Configure Supabase before signing in.",
        );
      }

      const { password: _password, ...userWithoutPassword } = foundUser;
      applyUser(userWithoutPassword);
    } finally {
      if (action === authAction.current && !cloudSession.current!.isPending()) setIsLoading(false);
    }
  };

  const register = async (email: string, password: string, name: string, profile: StudentRegistrationProfile) => {
    if (signingOut.current) throw new Error('Sign-out is still finishing. Please try again shortly.');
    const action = ++authAction.current;
    cloudSession.current!.allowSignIn();
    setIsLoading(true);
    const selectedSchool = findSchoolById(profile.schoolId);
    const customSchoolName = getCustomSchoolName(profile.schoolId);
    const normalizedEmail = normalizeEmail(email);

    try {
      const metadata = {
        name: name.trim(),
        role: "free" satisfies UserRole,
        accountSource: "self-signup",
        htin: profile.htin.trim(),
        studentId: profile.htin.trim(),
        className: profile.className.trim(),
        researchTopic: profile.researchTopic,
        schoolId: selectedSchool?.id || profile.schoolId,
        schoolName: selectedSchool?.name || customSchoolName || profile.schoolId,
        schoolLocation: selectedSchool?.location,
      };

      if (supabase) {
        const { data, error } = await runAuthRequest(() => supabase!.auth.signUp({
          email: normalizedEmail,
          password,
          options: { data: metadata, emailRedirectTo: window.location.origin + authLink('/login', emailDestination(profile.returnTo)) },
        }));

        if (error) throw new Error(error.message);
        if (!data.user) throw new Error("Account could not be created. Please try again.");
        if (action !== authAction.current) throw new Error('The account changed. Please sign in again.');
        if (!data.session) return { needsEmailConfirmation: true };

        if (action === authAction.current) await cloudSession.current!.accept(data.user);
        return { needsEmailConfirmation: false };
      }

      if (!isDemoAuthEnabled) {
        throw new Error("Account creation is not configured for this deployment.");
      }

      if (getDemoUsers().some((demoUser) => normalizeEmail(demoUser.email) === normalizedEmail)) {
        throw new Error("User already exists");
      }

      const newUser: DemoUser = {
        id: crypto.randomUUID?.() || Math.random().toString(36).slice(2),
        email: normalizedEmail,
        password,
        name: metadata.name,
        role: "free",
        studentId: metadata.studentId,
        htin: metadata.htin,
        className: metadata.className,
        researchTopic: metadata.researchTopic,
        schoolId: metadata.schoolId,
        schoolName: metadata.schoolName,
        schoolLocation: metadata.schoolLocation,
      };

      saveDemoUser(newUser);
      const { password: _password, ...userWithoutPassword } = newUser;
      applyUser(userWithoutPassword);
      return { needsEmailConfirmation: false };
    } finally {
      if (action === authAction.current && !cloudSession.current!.isPending()) setIsLoading(false);
    }
  };

  const registerSchool = async (email: string, password: string, schoolId: string, schoolName?: string, studentLimit = 50) => {
    setIsLoading(true);
    const selectedSchool = findSchoolById(schoolId);
    const customSchoolName = getCustomSchoolName(schoolId);
    const normalizedEmail = normalizeEmail(email);
    const resolvedSchoolId = selectedSchool?.id || schoolId;
    const resolvedSchoolName = selectedSchool?.name || schoolName || customSchoolName || "Health Training Institution";

    try {
      const metadata = {
        name: `${resolvedSchoolName} Admin`,
        role: "school-admin" satisfies UserRole,
        schoolId: resolvedSchoolId,
        schoolName: resolvedSchoolName,
        schoolLocation: selectedSchool?.location,
        studentLimit,
      };

      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: { data: metadata },
        });

        if (error) throw new Error(error.message);
        if (!data.user) throw new Error("School account could not be created. Please try again.");

        if (data.session) await cloudSession.current!.accept(data.user);
        return;
      }

      if (!isDemoAuthEnabled) {
        throw new Error("School signup is not configured for this deployment.");
      }

      if (getDemoUsers().some((demoUser) => normalizeEmail(demoUser.email) === normalizedEmail)) {
        throw new Error("School already exists with this email");
      }

      const newUser: DemoUser = {
        id: crypto.randomUUID?.() || Math.random().toString(36).slice(2),
        email: normalizedEmail,
        password,
        name: metadata.name,
        role: "school-admin",
        schoolId: metadata.schoolId,
        schoolName: metadata.schoolName,
        schoolLocation: metadata.schoolLocation,
      };

      saveDemoUser(newUser);
      const { password: _password, ...userWithoutPassword } = newUser;
      applyUser(userWithoutPassword);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {clearSessionCopies(window.sessionStorage)} catch { /* Tab storage unavailable. */ }
    try {clearRunCopies(window.sessionStorage)} catch { /* Tab storage unavailable. */ }
    ++authAction.current;
    signingOut.current = true;
    setIsLoading(true);
    cloudSession.current!.signOut();
    applyUser(null);
    try { window.localStorage.removeItem("currentProjectId"); } catch { /* Cache may be unavailable. */ }
    try {
      if (supabase) {
        const inFlight = pendingAuthRequest.current;
        let failed = false;
        try { failed = Boolean((await supabase.auth.signOut({ scope: 'local' })).error); }
        catch { failed = true; }
        if (inFlight) {
          // A password response can create a session after the first local clear.
          await inFlight.catch(() => undefined);
          try { failed = Boolean((await supabase.auth.signOut({ scope: 'local' })).error) || failed; }
          catch { failed = true; }
        }
        if (failed) throw new Error('This page is signed out, but server sign-out could not be confirmed. Reconnect and sign in then out again before sharing this device.');
      }
    } finally {
      signingOut.current = false;
      setIsLoading(false);
    }
  };

  const value: AuthContextType = {
    user,
    isLoading,
    login,
    register,
    registerSchool,
    logout,
    isPremium: () =>
      user?.role === "premium" ||
      user?.role === "school-admin" ||
      user?.role === "school-supervisor" ||
      user?.role === "school-student",
    isSchoolAdmin: () => user?.role === "school-admin" || user?.schoolMembership === "owner" || user?.schoolMembership === "admin",
    isSchoolSupervisor: () => user?.role === "school-supervisor" || user?.schoolMembership === "teacher",
    isSchoolStudent: () => user?.role === "school-student",
    school,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
