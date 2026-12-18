import { createClient } from "@supabase/supabase-js";

import { isSupabaseConfigured, runtimeConfig } from "@/lib/runtimeConfig";
import type { Database } from "./types";

// Detect the implicit email callback before the SDK consumes its fragment.
// This only selects an isolated UI. Supabase still validates the session.
const emailCallback = () => {
  if (typeof window === "undefined") return null;
  const query = new URLSearchParams(window.location.search);
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  if ((query.get("type") ?? fragment.get("type")) === "recovery") return "recovery";
  if (/^\/(login\/?)?$/.test(window.location.pathname) &&
      [query, fragment].some(params => params.has("error_code") || params.has("error"))) return "invalid";
  return null;
};
export const passwordCallback = emailCallback();

export const supabase = isSupabaseConfigured
  ? createClient<Database>(runtimeConfig.supabaseUrl, runtimeConfig.supabaseAnonKey,
    // A reset link must never reuse, replace or broadcast an ordinary login.
    passwordCallback ? { auth: {
      persistSession: false,
      autoRefreshToken: false,
      storageKey: "uhpab-password-recovery",
      detectSessionInUrl: passwordCallback === "recovery",
    } } : undefined)
  : null;
