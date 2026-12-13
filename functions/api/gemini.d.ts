export function onRequestPost(context: {
  request: Request;
  env: { GEMINI_API_KEY?: string; GOOGLE_AI_API_KEY?: string };
}): Promise<Response>;
export function onRequestGet(): Promise<Response>;
