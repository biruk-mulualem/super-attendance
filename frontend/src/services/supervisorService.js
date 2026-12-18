import api from './interceptor';

export async function listSupervisors() {
  try {
    const res = await api.get('/supervisors');
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}

export async function getSupervisorTeam(supervisorId) {
  try {
    const res = await api.get(`/supervisors/${supervisorId}/team`);
    return { ok: true, data: res.data.data };
  } catch (e) {
    return { ok: false, error: e?.response?.data?.message || e.message };
  }
}