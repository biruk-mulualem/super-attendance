import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker } from 'react-native-maps';
import type { LoggedInUser, Employee } from '../DashboardPage';
import { getSupervisorTeam } from '../../../services/supervisorService';
import { listAttendance } from '../../../services/attendanceService';
import {
  listEmployees,
  updateEmployee,
  getEmployee,
} from '../../../services/employeeService';

type Props = {
  user: LoggedInUser;
  onOpenEmployeeHistory?: (employeeId: string, employeeName: string) => void;
};

type StatusFilter = 'All' | 'Present' | 'Late' | 'Absent' | 'On Leave';

const STATUS_COLORS: Record<string, string> = {
  Present: '#059669',
  Late: '#d97706',
  Absent: '#dc2626',
  'On Leave': '#2563eb',
};

const STATUS_LABEL: Record<string, string> = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  on_leave: 'On Leave',
};

function todayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

type TeamMember = {
  id: string;
  name: string;
  phone?: string;
  employeeCode?: string | null;
  assignedCity?: string | null;
  photoUrl?: string | null;
  active?: boolean;
};

type TodayAttendance = {
  status: string;
  clockIn: string | null;
};

type AssignedLocation = {
  latitude: number;
  longitude: number;
  city?: string | null;
};

type CheckinLocation = {
  latitude: number;
  longitude: number;
  city?: string | null;
  mockedGps?: boolean;
  distanceM?: number | null;
  at?: string | null;
};

export default function SupervisorDashboard({
  user,
  onOpenEmployeeHistory,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [team, setTeam] = useState<TeamMember[]>([]);
  const [todayByUser, setTodayByUser] = useState<Record<string, TodayAttendance>>({});
  const [unassigned, setUnassigned] = useState<Employee[]>([]);

  const [addOpen, setAddOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [locationTarget, setLocationTarget] = useState<TeamMember | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('All');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Location modal state
  const [assignedLoc, setAssignedLoc] = useState<AssignedLocation | null>(null);
  const [checkinLoc, setCheckinLoc] = useState<CheckinLocation | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const mapRef = useRef<MapView>(null);
  const isAdmin = user.role === 'admin';

  const load = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    try {
      setError(null);

      const today = todayYmd();

      const [teamRes, attRes, empRes] = await Promise.all([
        getSupervisorTeam(String(user.id)),
        listAttendance({ supervisorId: String(user.id), from: today, to: today }),
        isAdmin ? listEmployees() : Promise.resolve({ ok: true, data: [] as any[] }),
      ]);

      if (reqId !== requestIdRef.current) return;

      if (!teamRes.ok) {
        throw new Error(teamRes.error || 'Failed to load team');
      }

      const teamData: TeamMember[] = (teamRes.data?.team ?? []) as TeamMember[];
      setTeam(teamData);

      const map: Record<string, TodayAttendance> = {};
      if (attRes.ok && Array.isArray(attRes.data)) {
        for (const row of attRes.data as any[]) {
          const uid = String(row.userId);
          const label = STATUS_LABEL[row.status] ?? row.status;
          map[uid] = { status: label, clockIn: row.clockIn ?? null };
        }
      }
      setTodayByUser(map);

      if (isAdmin && empRes.ok && Array.isArray(empRes.data)) {
        setUnassigned(
          (empRes.data as Employee[]).filter((e: any) => !e.supervisorId)
        );
      } else {
        setUnassigned([]);
      }
    } catch (e: any) {
      if (reqId !== requestIdRef.current) return;
      setError(e?.message || 'Failed to load dashboard');
    } finally {
      if (reqId === requestIdRef.current) setLoading(false);
    }
  }, [user.id, isAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(async () => {
    await load();
  }, [load]);

  const teamWithToday = useMemo(() => {
    return team.map((emp) => ({
      emp,
      today: todayByUser[String(emp.id)] as TodayAttendance | undefined,
    }));
  }, [team, todayByUser]);

  const counts = useMemo(() => {
    const c = { total: teamWithToday.length, Present: 0, Late: 0, Absent: 0, 'On Leave': 0 };
    teamWithToday.forEach(({ today }) => {
      if (!today) return;
      if (today.status in c) (c as any)[today.status]++;
    });
    return c;
  }, [teamWithToday]);

  const filteredTeam = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teamWithToday.filter(({ emp, today }) => {
      const matchesSearch =
        !q ||
        emp.name.toLowerCase().includes(q) ||
        (emp.employeeCode ?? '').toLowerCase().includes(q) ||
        (emp.assignedCity ?? '').toLowerCase().includes(q);
      const matchesFilter =
        filter === 'All' || (today && today.status === filter);
      return matchesSearch && matchesFilter;
    });
  }, [teamWithToday, search, filter]);

  const filteredUnassigned = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    if (!q) return unassigned;
    return unassigned.filter(
      (e: any) =>
        e.name.toLowerCase().includes(q) ||
        (e.employeeCode ?? '').toLowerCase().includes(q) ||
        (e.assignedCity ?? '').toLowerCase().includes(q)
    );
  }, [unassigned, addSearch]);

  // ---------- open location modal: load employee + today's check-in ----------
  const openLocationModal = useCallback(async (emp: TeamMember) => {
    setLocationTarget(emp);
    setAssignedLoc(null);
    setCheckinLoc(null);
    setLocError(null);
    setLocLoading(true);

    try {
      const today = todayYmd();
      const [empRes, attRes] = await Promise.all([
        getEmployee(emp.id),
        listAttendance({
          userId: emp.id,
          from: today,
          to: today,
        }),
      ]);

      // Assigned location from the employee record
      if (empRes.ok && empRes.data) {
        const e: any = empRes.data;
        if (e.assignedLat != null && e.assignedLng != null) {
          setAssignedLoc({
            latitude: Number(e.assignedLat),
            longitude: Number(e.assignedLng),
            city: e.assignedCity ?? null,
          });
        }
      }

      // Today's check-in location from attendance
      if (attRes.ok && Array.isArray(attRes.data) && attRes.data.length > 0) {
        const row: any = attRes.data[0];
        if (row.checkinLat != null && row.checkinLng != null) {
          setCheckinLoc({
            latitude: Number(row.checkinLat),
            longitude: Number(row.checkinLng),
            city: row.checkinCity ?? null,
            mockedGps: !!row.mockedGps,
            distanceM: row.distanceM ?? null,
            at: row.clockIn ?? null,
          });
        }
      }

      if (
        (!empRes.ok || !empRes.data) &&
        (!attRes.ok || !attRes.data || attRes.data.length === 0)
      ) {
        setLocError('No location data available for this employee.');
      }
    } catch (e: any) {
      setLocError(e?.message || 'Could not load location.');
    } finally {
      setLocLoading(false);
    }
  }, []);

  const closeLocationModal = () => {
    setLocationTarget(null);
    setAssignedLoc(null);
    setCheckinLoc(null);
    setLocError(null);
    setLocLoading(false);
  };

  const recenter = () => {
    const target = checkinLoc ?? assignedLoc;
    if (!target || !mapRef.current) return;
    mapRef.current.animateToRegion(
      {
        latitude: target.latitude,
        longitude: target.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      },
      400
    );
  };

  const primary = checkinLoc ?? assignedLoc;

  // ---------- assign / remove ----------
  const handleAssign = async (emp: Employee) => {
    if (!isAdmin) {
      Alert.alert('Not allowed', 'Only admins can assign employees to a supervisor.');
      return;
    }
    setBusyId(String(emp.id));
    try {
      const res = await updateEmployee(emp.id, { supervisorId: user.id });
      if (!res.ok) {
        Alert.alert('Error', res.error || 'Could not assign employee.');
        return;
      }
      setAddSearch('');
      setAddOpen(false);
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = (emp: TeamMember) => {
    if (!isAdmin) {
      Alert.alert('Not allowed', 'Only admins can unassign employees.');
      return;
    }
    Alert.alert(
      'Remove employee',
      `Unassign ${emp.name} from your team?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setBusyId(String(emp.id));
            try {
              const res = await updateEmployee(emp.id, { supervisorId: null });
              if (!res.ok) {
                Alert.alert('Error', res.error || 'Could not unassign employee.');
                return;
              }
              await refresh();
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  const StatCard = ({
    label,
    count,
    color,
    filterValue,
  }: {
    label: string;
    count: number;
    color: string;
    filterValue: StatusFilter;
  }) => {
    const active = filter === filterValue;
    return (
      <TouchableOpacity
        style={[styles.statCard, active && { backgroundColor: color }]}
        onPress={() => setFilter(active ? 'All' : filterValue)}
        activeOpacity={0.8}
      >
        <Text style={[styles.statValue, { color: active ? '#fff' : color }]}>
          {count}
        </Text>
        <Text style={[styles.statLabel, active && { color: '#fff' }]} numberOfLines={1}>
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.loadingText}>Loading dashboard...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={48} color="#dc2626" />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={refresh}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <>
      <View style={styles.container}>
        <View style={styles.topArea}>
          <Text style={styles.title}>{user.name}</Text>
          <Text style={styles.subtitle}>
            {user.department ?? ''}
            {user.salesRegion ? ` • ${user.salesRegion}` : ''}
          </Text>

          <View style={styles.statsRow}>
            <StatCard label="Total" count={counts.total} color="#374151" filterValue="All" />
            <StatCard label="On Time" count={counts.Present} color="#059669" filterValue="Present" />
            <StatCard label="Late" count={counts.Late} color="#d97706" filterValue="Late" />
            <StatCard label="Absent" count={counts.Absent} color="#dc2626" filterValue="Absent" />
            <StatCard label="On Leave" count={counts['On Leave']} color="#2563eb" filterValue="On Leave" />
          </View>

          <View style={styles.teamHeader}>
            <Text style={styles.sectionTitle}>
              My Team ({filteredTeam.length}/{team.length})
            </Text>
            {isAdmin && (
              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => {
                  setAddSearch('');
                  setAddOpen(true);
                }}
              >
                <Ionicons name="add" size={16} color="#fff" />
                <Text style={styles.addBtnText}>Add</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={18} color="#9ca3af" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search team by name, code, or city"
              placeholderTextColor="#9ca3af"
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Ionicons name="close-circle" size={18} color="#9ca3af" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {filteredTeam.length === 0 ? (
            <Text style={styles.emptyText}>
              {search || filter !== 'All'
                ? 'No employees match your filter.'
                : 'No employees assigned yet.'}
            </Text>
          ) : (
            filteredTeam.map(({ emp, today }) => {
              const status = today?.status ?? '';
              const statusColor = STATUS_COLORS[status] ?? '#6b7280';
              const busy = busyId === String(emp.id);

              return (
                <View key={emp.id} style={styles.row}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {emp.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
                    </Text>
                  </View>

                  <View style={styles.rowBody}>
                    <Text style={styles.empName} numberOfLines={1}>{emp.name}</Text>
                    <Text style={styles.empMeta} numberOfLines={1}>
                      {emp.employeeCode ?? '—'}
                      {emp.assignedCity ? ` • ${emp.assignedCity}` : ''}
                    </Text>
                    <View style={styles.todayRow}>
                      {today ? (
                        <>
                          <View style={[styles.statusDotSmall, { backgroundColor: statusColor }]} />
                          <Text style={[styles.todayText, { color: statusColor }]} numberOfLines={1}>
                            {today.status} • In {formatTime(today.clockIn)}
                          </Text>
                        </>
                      ) : (
                        <Text style={styles.todayText} numberOfLines={1}>No data today</Text>
                      )}
                    </View>
                  </View>

                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() => openLocationModal(emp)}
                    >
                      <Ionicons name="location-outline" size={18} color="#2563eb" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() => onOpenEmployeeHistory?.(String(emp.id), emp.name)}
                    >
                      <Ionicons name="calendar-outline" size={18} color="#2563eb" />
                    </TouchableOpacity>
                    {isAdmin && (
                      <TouchableOpacity
                        style={styles.iconBtn}
                        onPress={() => handleRemove(emp)}
                        disabled={busy}
                      >
                        <Ionicons name="trash-outline" size={18} color="#ef4444" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </View>

      {/* Assign modal */}
      <Modal visible={addOpen} transparent animationType="fade" onRequestClose={() => setAddOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setAddOpen(false)}>
          <Pressable style={styles.modalCard}>
            <Text style={styles.modalTitle}>Assign Employee</Text>
            <Text style={styles.modalSub}>Select an unassigned employee to add to your team.</Text>

            <View style={styles.modalSearchBar}>
              <Ionicons name="search-outline" size={16} color="#9ca3af" />
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Search by name, code, or city"
                placeholderTextColor="#9ca3af"
                value={addSearch}
                onChangeText={setAddSearch}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {addSearch.length > 0 && (
                <TouchableOpacity onPress={() => setAddSearch('')}>
                  <Ionicons name="close-circle" size={16} color="#9ca3af" />
                </TouchableOpacity>
              )}
            </View>

            {filteredUnassigned.length === 0 ? (
              <Text style={styles.emptyText}>
                {addSearch ? 'No employees match your search.' : 'No unassigned employees available.'}
              </Text>
            ) : (
              <ScrollView style={{ maxHeight: 300 }} keyboardShouldPersistTaps="handled">
                {filteredUnassigned.map((emp: any) => (
                  <TouchableOpacity
                    key={emp.id}
                    style={styles.pickRow}
                    onPress={() => handleAssign(emp)}
                    disabled={busyId === String(emp.id)}
                  >
                    <View style={styles.pickAvatar}>
                      <Text style={styles.avatarText}>
                        {emp.name.split(' ').map((w: string) => w[0]).slice(0, 2).join('')}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickName}>{emp.name}</Text>
                      <Text style={styles.pickMeta}>
                        {emp.employeeCode ?? '—'}
                        {emp.assignedCity ? ` • ${emp.assignedCity}` : ''}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnCancel, { marginTop: 12 }]}
              onPress={() => setAddOpen(false)}
            >
              <Text style={styles.modalBtnCancelText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Location modal — shows the EMPLOYEE's assigned + check-in location */}
      <Modal
        visible={!!locationTarget}
        animationType="slide"
        onRequestClose={closeLocationModal}
      >
        <View style={styles.mapScreen}>
          <View style={styles.mapHeader}>
            <TouchableOpacity onPress={closeLocationModal} style={styles.mapHeaderBtn}>
              <Ionicons name="chevron-back" size={22} color="#fff" />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.mapHeaderTitle} numberOfLines={1}>
                {locationTarget?.name ?? 'Employee location'}
              </Text>
              <Text style={styles.mapHeaderSub} numberOfLines={1}>
                {locationTarget?.assignedCity ?? 'Assigned + today check-in'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={recenter}
              style={styles.mapHeaderBtn}
              disabled={!primary}
            >
              <Ionicons
                name="locate-outline"
                size={22}
                color={primary ? '#fff' : 'rgba(255,255,255,0.4)'}
              />
            </TouchableOpacity>
          </View>

          <View style={{ flex: 1, backgroundColor: '#f4f6f8' }}>
            {locLoading ? (
              <View style={styles.center}>
                <ActivityIndicator size="large" color="#2563eb" />
                <Text style={styles.loadingText}>Loading location...</Text>
              </View>
            ) : !assignedLoc && !checkinLoc ? (
              <View style={styles.center}>
                <Ionicons name="location-outline" size={48} color="#9ca3af" />
                <Text style={styles.gpsErrorText}>
                  {locError ?? 'No location data for this employee.'}
                </Text>
              </View>
            ) : (
              <>
                <MapView
                  ref={mapRef}
                  style={{ flex: 1 }}
                  initialRegion={{
                    latitude: primary!.latitude,
                    longitude: primary!.longitude,
                    latitudeDelta: 0.02,
                    longitudeDelta: 0.02,
                  }}
                >
                  {assignedLoc && (
                    <Marker
                      coordinate={{
                        latitude: assignedLoc.latitude,
                        longitude: assignedLoc.longitude,
                      }}
                      title={`${locationTarget?.name ?? 'Employee'} — Assigned`}
                      description={assignedLoc.city ?? 'Assigned location'}
                      pinColor="#2563eb"
                    />
                  )}
                  {checkinLoc && (
                    <Marker
                      coordinate={{
                        latitude: checkinLoc.latitude,
                        longitude: checkinLoc.longitude,
                      }}
                      title={`${locationTarget?.name ?? 'Employee'} — Checked in`}
                      description={
                        checkinLoc.at
                          ? `Checked in at ${formatTime(checkinLoc.at)}`
                          : 'Check-in location'
                      }
                      pinColor={checkinLoc.mockedGps ? '#d97706' : '#059669'}
                    />
                  )}
                </MapView>

                <View style={styles.gpsInfoBar}>
                  <View style={{ flex: 1 }}>
                    {assignedLoc && (
                      <>
                        <Text style={styles.gpsInfoLabel}>
                          Assigned ({assignedLoc.city ?? 'GPS'})
                        </Text>
                        <Text style={styles.gpsInfoValue}>
                          {assignedLoc.latitude.toFixed(5)}, {assignedLoc.longitude.toFixed(5)}
                        </Text>
                      </>
                    )}
                    {checkinLoc && (
                      <>
                        <Text style={[styles.gpsInfoLabel, { marginTop: 6 }]}>
                          Checked in {checkinLoc.at ? `at ${formatTime(checkinLoc.at)}` : ''}
                          {checkinLoc.mockedGps ? ' • mocked GPS' : ''}
                        </Text>
                        <Text style={styles.gpsInfoValue}>
                          {checkinLoc.latitude.toFixed(5)}, {checkinLoc.longitude.toFixed(5)}
                        </Text>
                        {checkinLoc.distanceM != null && (
                          <Text style={styles.gpsInfoMeta}>
                            Distance from assigned: {checkinLoc.distanceM} m
                          </Text>
                        )}
                      </>
                    )}
                  </View>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },

  topArea: { paddingBottom: 8 },
  title: { fontSize: 24, fontWeight: '800', color: '#1a1a2e' },
  subtitle: { fontSize: 13, color: '#6b7280', marginTop: 2, marginBottom: 16 },

  statsRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    gap: 6, marginBottom: 18,
  },
  statCard: {
    flex: 1, backgroundColor: '#fff', borderRadius: 12,
    paddingVertical: 10, paddingHorizontal: 4, alignItems: 'center',
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 }, elevation: 1,
  },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 10, fontWeight: '700', color: '#6b7280', marginTop: 2 },

  teamHeader: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#374151' },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#2563eb', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 6,
  },
  addBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#fff', borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 8,
    marginBottom: 4,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 }, elevation: 1,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#111827', padding: 0 },

  list: { flex: 1 },
  listContent: { paddingBottom: 24 },

  row: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 12, padding: 10, marginBottom: 8,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 }, elevation: 1,
  },
  avatar: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#eff6ff',
    alignItems: 'center', justifyContent: 'center', marginRight: 10,
  },
  avatarText: { fontSize: 12, fontWeight: '800', color: '#2563eb' },
  rowBody: { flex: 1 },
  empName: { fontSize: 14, fontWeight: '700', color: '#1a1a2e' },
  empMeta: { fontSize: 11, color: '#9ca3af', marginTop: 1 },
  todayRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  statusDotSmall: { width: 6, height: 6, borderRadius: 3, marginRight: 4 },
  todayText: { fontSize: 11, color: '#374151', fontWeight: '600' },

  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },

  emptyText: {
    fontSize: 13, color: '#9ca3af', fontStyle: 'italic',
    textAlign: 'center', paddingVertical: 20,
  },

  modalBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center', alignItems: 'center', padding: 24,
  },
  modalCard: {
    width: '100%', maxWidth: 380,
    backgroundColor: '#fff', borderRadius: 16, padding: 20,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#1a1a2e' },
  modalSub: { fontSize: 12, color: '#6b7280', marginTop: 4, marginBottom: 12 },

  modalSearchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#f9fafb', borderRadius: 10,
    borderWidth: 1, borderColor: '#e5e7eb',
    paddingHorizontal: 10, paddingVertical: 8,
    marginBottom: 10,
  },
  modalSearchInput: { flex: 1, fontSize: 13, color: '#111827', padding: 0 },

  pickRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
  },
  pickAvatar: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: '#eff6ff',
    alignItems: 'center', justifyContent: 'center', marginRight: 10,
  },
  pickName: { fontSize: 14, fontWeight: '700', color: '#1a1a2e' },
  pickMeta: { fontSize: 11, color: '#9ca3af', marginTop: 1 },

  modalBtn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
  modalBtnCancel: { backgroundColor: '#f3f4f6', alignItems: 'center' },
  modalBtnCancelText: { fontSize: 14, fontWeight: '700', color: '#374151' },
  modalBtnPrimary: { backgroundColor: '#2563eb', alignItems: 'center' },
  modalBtnPrimaryText: { fontSize: 14, fontWeight: '700', color: '#fff' },

  // Map screen
  mapScreen: { flex: 1, backgroundColor: '#fff' },
  mapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563eb',
    paddingTop: 48,
    paddingBottom: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  mapHeaderBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapHeaderTitle: { color: '#fff', fontSize: 16, fontWeight: '800' },
  mapHeaderSub: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 1 },

  gpsInfoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    gap: 10,
  },
  gpsInfoLabel: { fontSize: 11, color: '#6b7280', fontWeight: '600' },
  gpsInfoValue: { fontSize: 14, fontWeight: '800', color: '#1a1a2e', marginTop: 2 },
  gpsInfoMeta: { fontSize: 11, color: '#9ca3af', marginTop: 2 },

  gpsErrorText: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginTop: 12,
    paddingHorizontal: 24,
  },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  loadingText: { marginTop: 10, color: '#6b7280', fontSize: 13 },
  errorText: { marginTop: 12, color: '#dc2626', textAlign: 'center', fontSize: 14 },
  retryBtn: {
    marginTop: 16, backgroundColor: '#2563eb',
    paddingVertical: 10, paddingHorizontal: 24, borderRadius: 8,
  },
  retryText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});