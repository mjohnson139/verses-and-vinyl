export interface BuildInfo {
  platform: 'ios' | 'android' | 'web' | 'other';
  version: string | null;
  build: string | null;
  /** Short git SHA of the running bundle (inlined by metro.config.js), or null. */
  commit: string | null;
  channel: string | null;
  updatesEnabled: boolean;
  /** Running the code the build shipped with, not a downloaded update. */
  embedded: boolean;
  updateCreatedAt: Date | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * One muted line naming the exact code a build is running:
 * `v0.1.0 (12) · 47dfe35 · preview · built-in`, or `… · update Dec 1` once an
 * over-the-air update is running. The commit is the running bundle's, so after
 * an update it names the update's commit.
 */
export function buildLabel(info: BuildInfo): string {
  if (info.platform === 'web') return info.commit ? `web · ${info.commit}` : 'web';
  const parts = [`v${info.version ?? '?'}${info.build ? ` (${info.build})` : ''}`];
  if (info.commit) parts.push(info.commit);
  if (info.channel) parts.push(info.channel);
  if (info.updatesEnabled) {
    const at = info.updateCreatedAt;
    parts.push(info.embedded ? 'built-in' : at ? `update ${MONTHS[at.getMonth()]} ${at.getDate()}` : 'update');
  }
  return parts.join(' · ');
}
