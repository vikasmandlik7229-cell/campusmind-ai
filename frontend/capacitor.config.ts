import type { CapacitorConfig } from '@capacitor/cli';

// The app is a server-rendered Next.js site (middleware + API proxy rewrites), so it can't be
// statically exported into webDir and bundled offline. Instead the WebView just loads the live
// Vercel deployment directly — webDir only needs a placeholder file to satisfy `cap add`.
const config: CapacitorConfig = {
  appId: 'com.campusmind.ai',
  appName: 'CampusMind AI',
  webDir: 'out',
  server: {
    url: 'https://campusmind-ai-six.vercel.app',
    androidScheme: 'https',
  },
};

export default config;
