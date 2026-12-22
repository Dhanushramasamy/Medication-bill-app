// Hosting errors can return a plain-text message or an HTML page instead of JSON.
export async function apiResponse(response: Response, fallback: string) {
  const result = await response.json().catch(() => null);
  if (!response.ok || !result || typeof result !== 'object' || result.ok === false) {
    throw new Error(typeof result?.error === 'string' ? result.error : fallback);
  }
  return result;
}
