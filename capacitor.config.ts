import { CapacitorConfig } from '@capacitor/cli';

const migrationTest=process.env.SB78_MIGRATION_ANDROID_TEST==='yes';
const migrated=process.env.SB78_MIGRATED_PRODUCTION==='yes';
if(migrated&&migrationTest)throw Error('ANDROID_SCOPE_MISMATCH');
const config: CapacitorConfig = {
  ...(migrated?{loggingBehavior:'none' as const}:{}),
  appId: migrationTest?'ru.sportbuddy.mobile.migrationtest':'ru.sportbuddy.mobile',
  appName: migrationTest?'SportBuddy78 · Тест':migrated?'SportBuddy78':'SportBuddy СПб',
  webDir: migrationTest?'dist-russian-stage':migrated?'dist-migrated-production':'dist',
  // Identify native WebView map requests without changing the browser identity.
  appendUserAgent: 'SportBuddy78/1.0 (+https://sportbuddy78.pro)',
  server: {
    androidScheme: 'https',
    // Keep bundled assets separate from the real API host.
    hostname: 'localhost',
    cleartext: !migrationTest&&!migrated,
  },
  android: {
    allowMixedContent: !migrationTest&&!migrated,
    // RuStore release signing is configured in android/app/build.gradle
    ...(migrationTest?{}:{buildOptions: {
      keystorePath: 'sportbuddy-release.keystore',
      keystoreAlias: 'sportbuddy',
    }}),
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#020617',
      androidSplashResourceName: 'splash',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    Geolocation: {
      // Used only for matching athletes in Saint Petersburg
      permissions: ['location'],
    },
    Camera: {
      // Personal photo & sport portfolio (max 5 images)
      permissions: ['camera', 'photos'],
    },
  },
};

export default config;
