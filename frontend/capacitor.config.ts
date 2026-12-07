import type { CapacitorConfig } from '@capacitor/cli';

// The app is a server-rendered Next.js site (middleware + API proxy rewrites), so it can't be
// statically exported into webDir and bundled offline. Instead the WebView just loads either the
// live Vercel deployment or a local dev server directly — webDir only needs a placeholder file to
// satisfy `cap add`.
//
// Set CAP_SERVER_URL before `npx cap sync android` to point a build at a local server instead of
// production, e.g. CAP_SERVER_URL=http://192.168.1.50:3000 (use `ipconfig`/`ifconfig` to find your
// machine's LAN IP — "localhost" would resolve to the phone itself, not your computer).
const serverUrl = process.env.CAP_SERVER_URL ?? 'https://campusmind-ai-six.vercel.app';

const config: CapacitorConfig = {
  appId: 'com.campusmind.ai',
  appName: 'CampusMind AI',
  webDir: 'out',
  server: {
    url: serverUrl,
    androidScheme: serverUrl.startsWith('https') ? 'https' : 'http',
    // Plain HTTP (a local dev server) is blocked by Android by default past API 28 — only needed
    // for local-network testing; production always uses https and ignores this.
    cleartext: !serverUrl.startsWith('https'),
  },
};

export default config;
