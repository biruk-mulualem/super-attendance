import api from './interceptor';

export async function getSettings() {
  try {
    const res = await api.get('/settings');
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function updateSettings(patch) {
  try {
    const res = await api.patch('/settings', patch);
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}