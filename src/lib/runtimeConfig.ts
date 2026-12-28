const clean = (value: unknown) => typeof value === "string" ? value.trim() : "";

// Static reads prevent unrelated VITE_ variables entering the browser bundle.
export const runtimeConfig = {
  projectStudyJourney: import.meta.env.DEV && clean(import.meta.env.VITE_PROJECT_STUDY_JOURNEY) === 'true',
  projectReviewHistory: import.meta.env.DEV && clean(import.meta.env.VITE_PROJECT_REVIEW_HISTORY) === 'true',
  projectAppendixUploads: import.meta.env.DEV && clean(import.meta.env.VITE_PROJECT_APPENDIX_UPLOADS) === 'true',
  privateResearchReady: clean(import.meta.env.VITE_PRIVATE_RESEARCH_READY) === 'true',
  privateProposalDraft: clean(import.meta.env.VITE_PRIVATE_PROPOSAL_DRAFT) === 'true',
  supabaseUrl: clean(import.meta.env.VITE_SUPABASE_URL),
  supabaseAnonKey: clean(import.meta.env.VITE_SUPABASE_ANON_KEY),
  googleAiApiKey: clean(import.meta.env.VITE_GOOGLE_AI_API_KEY),
  googleAiModel: clean(import.meta.env.VITE_GOOGLE_AI_MODEL) || "gemini-3.6-flash",
  openAiApiKey: clean(import.meta.env.VITE_OPENAI_API_KEY),
  allowBrowserOpenAi: clean(import.meta.env.VITE_ALLOW_BROWSER_OPENAI) === "true",
};

export const isSupabaseConfigured =
  runtimeConfig.supabaseUrl.length > 0 && runtimeConfig.supabaseAnonKey.length > 0;

export const isDemoAuthEnabled =
  clean(import.meta.env.VITE_ENABLE_DEMO_AUTH) === "true" || (!isSupabaseConfigured && import.meta.env.DEV);

export const getMissingProductionConfig = () => {
  const missing: string[] = [];
  if (!runtimeConfig.supabaseUrl) missing.push("VITE_SUPABASE_URL");
  if (!runtimeConfig.supabaseAnonKey) missing.push("VITE_SUPABASE_ANON_KEY");
  return missing;
};
