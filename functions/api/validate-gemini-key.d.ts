export function onRequestPost(context: {
  request: Request;
  env?: Record<string, unknown>;
}): Promise<Response>;
