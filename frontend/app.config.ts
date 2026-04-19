import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Prop Desk',
  slug: 'prop-desk',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'recrm',
  userInterfaceStyle: 'automatic',
  splash: {
    backgroundColor: '#0F1923',
  },
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.yourname.propdesk',
    infoPlist: {
      NSMicrophoneUsageDescription: 'Prop Desk needs microphone access to record property descriptions by voice.',
      NSPhotoLibraryUsageDescription: 'Prop Desk needs photo access to upload property photos.',
      NSLocationWhenInUseUsageDescription: 'Prop Desk uses your location to auto-fill the property address.',
    },
  },
  android: {
    package: 'com.yourname.propdesk',
    permissions: [
      'RECORD_AUDIO',
      'READ_EXTERNAL_STORAGE',
      'WRITE_EXTERNAL_STORAGE',
      'ACCESS_FINE_LOCATION',
    ],
  },
  web: {
    bundler: 'metro',
    output: 'static',
  },
  plugins: [
    'expo-router',
    'expo-font',
    'expo-av',
    'expo-image-picker',
    'expo-location',
    'expo-secure-store',
    // Required for expo-auth-session Google OAuth deep-link callback
    [
      'expo-auth-session',
      {
        scheme: 'recrm',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiBaseUrl:
      process.env.EXPO_PUBLIC_API_BASE_URL ||
      process.env.API_BASE_URL ||
      'http://localhost:3000',
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL,
    supabaseAnonKey:
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY,
  },
});
