import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import type { BuildInfo } from './buildLabel';

/** Reads what this build is running; never throws, so it can't crash the library. */
export function readBuildInfo(): BuildInfo {
  const platform = Platform.OS === 'ios' || Platform.OS === 'android' || Platform.OS === 'web' ? Platform.OS : 'other';
  const info: BuildInfo = {
    platform,
    version: null,
    build: null,
    channel: null,
    updatesEnabled: false,
    embedded: false,
    updateId: null,
    updateCreatedAt: null,
  };
  if (platform === 'web') return info;
  try {
    info.version = Application.nativeApplicationVersion;
    info.build = Application.nativeBuildVersion;
    info.channel = Updates.channel;
    info.updatesEnabled = Updates.isEnabled;
    info.embedded = Updates.isEmbeddedLaunch;
    info.updateId = Updates.updateId;
    info.updateCreatedAt = Updates.createdAt;
  } catch {
    // keep whatever was read; the label just shows less
  }
  return info;
}
