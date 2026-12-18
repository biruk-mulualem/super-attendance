import api, { getOrCreateDeviceId } from './interceptor';

export async function checkIn({
  selfieUri,
  latitude,
  longitude,
  city,
  mockedGps,
  vpnActive,
  canMockLocation,
}) {
  try {
    const deviceId = await getOrCreateDeviceId();

    const form = new FormData();
    form.append('latitude', String(latitude));
    form.append('longitude', String(longitude));
    if (city) form.append('city', city);
    form.append('deviceId', deviceId);
    if (mockedGps === true || mockedGps === 'true') {
      form.append('mockedGps', 'true');
    }
    if (vpnActive === true || vpnActive === 'true') {
      form.append('vpnActive', 'true');
    }
    if (canMockLocation === true || canMockLocation === 'true') {
      form.append('canMockLocation', 'true');
    }

    if (selfieUri) {
      const filename = selfieUri.split('/').pop() || 'selfie.jpg';
      const m = /\.(\w+)$/.exec(filename);
      const type = m ? `image/${m[1]}` : 'image/jpeg';
      form.append('selfie', { uri: selfieUri, name: filename, type });
    }

    const res = await api.post('/attendance/check-in', form);
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function myHistory(params = {}) {
  try {
    const res = await api.get('/attendance/me', { params });
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function listAttendance(params = {}) {
  try {
    const res = await api.get('/attendance', { params });
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function todaySummary() {
  try {
    const res = await api.get('/attendance/summary/today');
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function totalAttendanceCount() {
  try {
    const res = await api.get('/attendance/count');
    return { ok: true, count: res.data.data.total };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}