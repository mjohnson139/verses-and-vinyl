// The one allowed list for e2e network requests.
// Hard line (AGENTS.md): "Any request to a host other than these. Apple and
// Google: the songwriter's own iCloud and Google Drive/Docs ... Anthropic
// (`api.anthropic.com`): only as the song helper rule above says."
//
// The web build talks to none of them, so none is listed. No e2e test presses
// the Anthropic "Test" button, so api.anthropic.com stays off this list. The
// OpenRouter tests (openRouter.spec.ts) answer from a test fetch in the page,
// so openrouter.ai stays off it too: a real request there fails the test.
// The backup epic adds Apple and Google hosts here, together with a test.
export const allowedHostnames = ['127.0.0.1', 'localhost'];

// Schemes with no network host.
export const allowedProtocols = ['data:', 'blob:', 'about:'];

export function isAllowedUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (allowedProtocols.includes(parsed.protocol)) return true;
  return allowedHostnames.includes(parsed.hostname);
}
