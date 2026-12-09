// The one allowed list for e2e network requests.
// Hard line (AGENTS.md): "Never ... send anything to a host other than the
// songwriter's own iCloud Drive and Google Drive/Docs."
//
// The web build talks to neither iCloud nor Google, so neither is listed.
// The backup epic adds those hosts here, together with a test.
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
