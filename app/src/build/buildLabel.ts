export interface BuildInfo {
  platform: 'ios' | 'android' | 'web' | 'other';
  version: string | null;
  build: string | null;
  channel: string | null;
  updatesEnabled: boolean;
  embedded: boolean;
  updateId: string | null;
  updateCreatedAt: Date | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** One muted line naming the exact code a build is running, e.g. `v0.1.0 (12) · preview · update 4f71a2c · Dec 1`. */
export function buildLabel(info: BuildInfo): string {
  if (info.platform === 'web') return 'web';
  const parts = [`v${info.version ?? '?'}${info.build ? ` (${info.build})` : ''}`];
  if (info.channel) parts.push(info.channel);
  if (info.updatesEnabled) {
    if (info.embedded || !info.updateId) {
      parts.push('built-in');
    } else {
      // EAS update ids are UUIDv7: the start is a timestamp shared by updates
      // made close together, so the distinguishing part is the end.
      parts.push(`update ${info.updateId.replace(/-/g, '').slice(-7)}`);
      if (info.updateCreatedAt) {
        parts.push(`${MONTHS[info.updateCreatedAt.getMonth()]} ${info.updateCreatedAt.getDate()}`);
      }
    }
  }
  return parts.join(' · ');
}
