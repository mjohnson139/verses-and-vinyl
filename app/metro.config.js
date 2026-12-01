const { execSync } = require('child_process');
const { getDefaultConfig } = require('expo/metro-config');

/*
 * The commit a bundle is made from, shown in the footer of My Songs
 * (src/build). Metro inlines EXPO_PUBLIC_ variables into the bundle, so the
 * commit never enters the app config: the `fingerprint` runtime version
 * hashes that config, and a per-commit value there would strand every build.
 * On EAS Build the commit comes from EAS_BUILD_GIT_COMMIT_HASH; elsewhere
 * (eas update, the web export) from git.
 */
if (!process.env.EXPO_PUBLIC_GIT_SHA) {
  let sha = process.env.EAS_BUILD_GIT_COMMIT_HASH || '';
  if (!sha) {
    try {
      sha = execSync('git rev-parse HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      sha = '';
    }
  }
  process.env.EXPO_PUBLIC_GIT_SHA = sha.slice(0, 7);
}

module.exports = getDefaultConfig(__dirname);
