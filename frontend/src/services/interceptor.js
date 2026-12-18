// src/stores/interceptor.js
import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { API_BASE } from '../constants/config';

// ============================================================================
// UNAUTHORIZED HANDLER — app sets this so the interceptor can force logout
// ============================================================================
let onUnauthorized = null;
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// ============================================================================
// AXIOS INSTANCE
// ============================================================================
const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// ============================================================================
// DEVICE ID — stable per install (used for device binding on check-in)
// ============================================================================
const DEVICE_ID_KEY = 'sa_device_id';

// Stable per-app-session fallback in case SecureStore is unavailable.
// Previously `rn-fallback-${Date.now()}` created a new value on every call,
// which broke device binding (second check-in => DEVICE_MISMATCH).
const SESSION_FALLBACK = `rn-fallback-${Date.now()}-${Math.random()
  .toString(36)
  .slice(2, 10)}`;
let memDeviceId = null;

export async function getOrCreateDeviceId() {
  // 1) try persistent storage
  try {
    let id = await SecureStore.getItemAsync(DEVICE_ID_KEY);
    if (!id) {
      id = `rn-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      await SecureStore.setItemAsync(DEVICE_ID_KEY, id);
    }
    memDeviceId = id;
    return id;
  } catch {
    // 2) stable in-memory fallback for the whole session
    if (!memDeviceId) memDeviceId = SESSION_FALLBACK;
    return memDeviceId;
  }
}

// ============================================================================
// REQUEST INTERCEPTOR — attach Bearer token + device id
// ============================================================================
api.interceptors.request.use(
  async (config) => {
    try {
      const token = await SecureStore.getItemAsync('token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (e) {
      console.error('Token read failed:', e);
    }

    // identify the client type + device id
    config.headers['x-client-type'] = 'mobile';
    config.headers['x-device-id'] = await getOrCreateDeviceId();

    return config;
  },
  (error) => Promise.reject(error)
);

// ============================================================================
// TOKEN REFRESH STATE
// ============================================================================
let isRefreshing = false;
let pendingQueue = [];

function processQueue(newToken) {
  pendingQueue.forEach((cb) => cb(newToken));
  pendingQueue = [];
}

async function clearAuthStorage() {
  try {
    await SecureStore.deleteItemAsync('token');
    await SecureStore.deleteItemAsync('refreshToken');
    await SecureStore.deleteItemAsync('user');
  } catch {}
}

// ============================================================================
// RESPONSE INTERCEPTOR
// ============================================================================
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const original = error.config || {};
    const method = original.method?.toUpperCase();
    const url = original.url || '';

    // ------------------------------------------------------------------------
    // SILENT endpoints — the calling screen handles its own UX (no auto-logout)
    // ------------------------------------------------------------------------
    const SILENT = [
      '/auth/login',
      '/auth/refresh',
    ];
    const isSilent = SILENT.some((u) => url.includes(u));

    // ------------------------------------------------------------------------
    // 401 — try refresh once, otherwise logout
    // ------------------------------------------------------------------------
    if (status === 401) {
      if (isSilent) return Promise.reject(error);

      if (original._retry) {
        await clearAuthStorage();
        if (typeof onUnauthorized === 'function') onUnauthorized();
        return Promise.reject(error);
      }

      const refreshToken = await SecureStore.getItemAsync('refreshToken');
      if (!refreshToken) {
        await clearAuthStorage();
        if (typeof onUnauthorized === 'function') onUnauthorized();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingQueue.push((newToken) => {
            if (!newToken) return reject(error);
            original.headers.Authorization = `Bearer ${newToken}`;
            resolve(api(original));
          });
        });
      }

      original._retry = true;
      isRefreshing = true;

      try {
        const res = await axios.post(
          `${API_BASE}/auth/refresh`,
          { refreshToken },
          { headers: { 'Content-Type': 'application/json' } }
        );

        const newAccessToken = res.data?.data?.accessToken;
        if (!newAccessToken) throw new Error('No access token returned');

        await SecureStore.setItemAsync('token', newAccessToken);
        processQueue(newAccessToken);

        original.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(original);
      } catch (refreshErr) {
        processQueue(null);
        await clearAuthStorage();
        if (typeof onUnauthorized === 'function') onUnauthorized();
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    // ------------------------------------------------------------------------
    // 403 — deactivated or forbidden
    // ------------------------------------------------------------------------
    if (status === 403) {
      if (isSilent) return Promise.reject(error);

      if (code === 'ACCOUNT_DEACTIVATED') {
        console.warn('🚫 Account deactivated — forcing logout');
        await clearAuthStorage();
        if (typeof onUnauthorized === 'function') onUnauthorized();
        return Promise.reject(error);
      }

      console.warn(`⛔ Forbidden: ${method} ${url}`);
      return Promise.reject(error);
    }

    // ------------------------------------------------------------------------
    // 404 on silent lookups — just reject
    // ------------------------------------------------------------------------
    if (status === 404 && isSilent) {
      return Promise.reject(error);
    }

    // ------------------------------------------------------------------------
    // Everything else — real error
    // ------------------------------------------------------------------------
    if (!isSilent) {
      console.error(`❌ ${status} ${method} ${url}`);
    }
    return Promise.reject(error);
  }
);

export default api;