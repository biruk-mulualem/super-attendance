import Constants from 'expo-constants';
import { Platform } from 'react-native';

function resolveApiBase() {
  // 1. env override (Expo public env)
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  }

  // 2. derive from Expo dev host
  const hostUri =
    Constants.expoConfig?.hostUri ||
    Constants.manifest?.hostUri ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost;

  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host) return `http://${host}:3001/api`;
  }

  // 3. fallback
  if (Platform.OS === 'android') return 'http://10.0.2.2:3001/api';
  return 'http://localhost:3001/api';
}

export const API_BASE = resolveApiBase();

// Public host (for file URLs like /uploads/selfies/x.jpg)
export const SERVER_BASE = API_BASE.replace(/\/api$/, '');

console.log('[config] API_BASE:', API_BASE);