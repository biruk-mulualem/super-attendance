// src/services/employeeService.js
import api from './interceptor';

export async function listEmployees(params = {}) {
  try {
    const res = await api.get('/employees', { params });
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function getEmployee(id) {
  try {
    const res = await api.get(`/employees/${id}`);
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function createEmployee(payload) {
  try {
    const res = await api.post('/employees', payload);
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function updateEmployee(id, payload) {
  try {
    const res = await api.patch(`/employees/${id}`, payload);
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function deactivateEmployee(id) {
  try {
    const res = await api.post(`/employees/${id}/deactivate`);
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function reactivateEmployee(id) {
  try {
    const res = await api.post(`/employees/${id}/reactivate`);
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function deleteEmployee(id) {
  try {
    const res = await api.delete(`/employees/${id}`);
    return { ok: true, message: res.data.message };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function setEmployeeLocation(id, payload) {
  try {
    const res = await api.patch(`/employees/${id}/location`, payload);
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function uploadEmployeePhoto(id, photoUri) {
  try {
    const form = new FormData();
    const filename = photoUri.split('/').pop() || `profile-${id}.jpg`;
    const m = /\.(\w+)$/.exec(filename);
    const type = m ? `image/${m[1]}` : 'image/jpeg';
    form.append('profilePicture', { uri: photoUri, name: filename, type });

    const res = await api.post(`/employees/${id}/photo`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return { ok: true, photoUrl: res.data.data.photoUrl };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

// ============================================================================
// PENDING SIGN-UP REQUESTS (admin)
// ============================================================================

export async function getPendingSignups() {
  try {
    const res = await api.get('/employees/pending-requests');
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function approveSignup(id, userId) {
  try {
    const res = await api.post(
      `/employees/pending-requests/${id}/approve`,
      userId ? { userId } : {}
    );
    return { ok: true, data: res.data.data, message: res.data.message };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function rejectSignup(id, note) {
  try {
    const res = await api.post(`/employees/pending-requests/${id}/reject`, {
      note,
    });
    return { ok: true, message: res.data.message };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}