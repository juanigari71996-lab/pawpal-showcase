import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'lat.pawpal.app',
  appName: 'PawPal',
  webDir: 'dist',
  server: {
    // In production, load from the bundled assets
    // For dev, uncomment the url below and run `bun run dev --host`
    // url: 'http://YOUR_LOCAL_IP:3000',
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false, // We hide it manually after app loads
      backgroundColor: '#006B54',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#006B54',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
