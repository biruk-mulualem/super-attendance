// src/services/authService.js
import * as SecureStore from 'expo-secure-store';
import api from './interceptor';

export async function login(phone, password) {
  try {
    const res = await api.post('/auth/login', { phone, password });
    const { accessToken, refreshToken, user } = res.data.data;

    await SecureStore.setItemAsync('token', accessToken);
    await SecureStore.setItemAsync('refreshToken', refreshToken);
    await SecureStore.setItemAsync('user', JSON.stringify(user));

    return { ok: true, user };
  } catch (e) {
    const message = e?.response?.data?.message || e?.message || 'Login failed';
    return { ok: false, error: message };
  }
}

export async function logout() {
  try {
    await Promise.all([
      SecureStore.deleteItemAsync('token'),
      SecureStore.deleteItemAsync('refreshToken'),
      SecureStore.deleteItemAsync('user'),
    ]);
  } catch {}
}

export async function me() {
  try {
    const res = await api.get('/auth/me');
    return res.data.data;
  } catch {
    return null;
  }
}

export async function restoreSession() {
  const token = await SecureStore.getItemAsync('token');
  if (!token) return null;

  const userRaw = await SecureStore.getItemAsync('user');
  if (userRaw) {
    try {
      return JSON.parse(userRaw);
    } catch {}
  }
  return me();
}

// ============================================================================
// SIGN-UP REQUEST (public) — employee submits name + phone + optional photo.
// Creates a pending SignupRequest that an admin must approve.
// ============================================================================
export async function submitSignupRequest({ name, phone, photoUri }) {
  try {
    const form = new FormData();
    form.append('name', name);
    form.append('phone', phone);

    if (photoUri) {
      const filename = photoUri.split('/').pop() || `signup-${Date.now()}.jpg`;
      const m = /\.(\w+)$/.exec(filename);
      const type = m ? `image/${m[1]}` : 'image/jpeg';
      form.append('profilePicture', { uri: photoUri, name: filename, type });
    }

    console.log('PHOTO URI:', photoUri);

    const res = await api.post('/auth/signup-request', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });

    return { ok: true, data: res.data.data, message: res.data.message };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}