/**
 * Suno's addresses (epic #168, #242). Read from Suno's own public sign-in data on 2027-01-01
 * (`api.suno.com/.well-known/oauth-protected-resource/mcp`). The app talks to these hosts only after the
 * songwriter taps Connect Suno.
 */
export const SUNO_MCP = 'https://api.suno.com/mcp';
const OAUTH = 'https://studio-api-prod.suno.com/api/v2/external/oauth';
export const SUNO_OAUTH = {
  issuer: OAUTH,
  register: `${OAUTH}/register/`,
  authorize: `${OAUTH}/authorize/`,
  token: `${OAUTH}/token/`,
  revoke: `${OAUTH}/revoke_token/`,
};

/** Only what the app uses. It does not ask to change or organize the songwriter's Suno library. */
export const SUNO_SCOPES = 'api:v0 credits:spend library:read download profile:read offline_access';

/** Suno plays a take from here, signed in as the songwriter. */
export const streamUrl = (clipId: string) => `https://api.suno.com/v0/audio/${encodeURIComponent(clipId)}/stream`;

/**
 * Suno does not send a sign-in back to an app address, only to an https page. This static page (`docs/site/suno/`)
 * opens the app again and does nothing else. Each test app has its own path, so the page knows which app to open.
 */
export const RETURN_BASE = 'https://verses-and-vinyl.vercel.app';
export const RETURN_SCHEMES = { app: 'versesandvinyl', preview: 'versesandvinyl-preview' } as const;
export type ReturnApp = keyof typeof RETURN_SCHEMES;
export const returnUrl = (app: ReturnApp) => `${RETURN_BASE}/suno/${app}`;

/** The hosts a finished file can come from. Any other address is refused. */
export function isSunoFile(url: string): boolean {
  const host = /^https:\/\/([a-z0-9.-]+)(?::443)?\//i.exec(url)?.[1]?.toLowerCase() ?? '';
  return ['suno.com', 'suno.ai'].some((h) => host === h || host.endsWith(`.${h}`));
}

/** A song's page on Suno, for Open in Suno. Nothing else is opened. */
export const isSunoPage = (url: string): boolean => /^https:\/\/(www\.)?suno\.com\//.test(url);
