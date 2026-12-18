import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Pressable,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import AppHeader from '../../components/AppHeader';
import type { LoggedInUser } from '../dashboard/DashboardPage';
import { listAttendance } from '../../services/attendanceService';
import { listSupervisors } from '../../services/supervisorService';

type Props = {
  user: LoggedInUser;
  onLogout?: () => void;
  onOpenEmployeeHistory: (employeeId: string, employeeName: string) => void;
};

type ApiStatus = 'present' | 'late' | 'absent' | 'on_leave';

type AttendanceRow = {
  id: number | string;
  userId: number | string;
  employeeName: string | null;
  employeeCode: string | null;
  supervisorName: string | null;
  date: string;
  clockIn: string | null;
  clockOut: string | null;
  hours: number | string | null;
  status: ApiStatus;
  checkinCity?: string | null;
  selfieUrl?: string | null;
};

type Supervisor = {
  id: string;
  name: string;
  salesRegion?: string | null;
};

const STATUS_LABEL: Record<ApiStatus, string> = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  on_leave: 'On Leave',
};

const STATUS_COLORS: Record<string, string> = {
  Present: '#059669',
  Late: '#d97706',
  Absent: '#dc2626',
  'On Leave': '#2563eb',
};

const STATUS_BG: Record<string, string> = {
  Present: '#ecfdf5',
  Late: '#fffbeb',
  Absent: '#fef2f2',
  'On Leave': '#eff6ff',
};

const STATUS_OPTIONS = ['All', 'Present', 'Late', 'Absent', 'On Leave'] as const;
type StatusFilter = (typeof STATUS_OPTIONS)[number];

const STATUS_TO_API: Record<Exclude<StatusFilter, 'All'>, ApiStatus> = {
  Present: 'present',
  Late: 'late',
  Absent: 'absent',
  'On Leave': 'on_leave',
};

const PAGE_SIZE = 10;

function initials(name: string | null | undefined): string {
  if (!name) return '?';
  return name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('');
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  return dateStr.length >= 10 ? dateStr.slice(0, 10) : dateStr;
}

// YYYY-MM-DD from a Date, in local time
function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function prettyDate(ymd: string | null): string {
  if (!ymd) return 'Any';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function AttendanceRecordsPage({
  user,
  onLogout,
  onOpenEmployeeHistory,
}: Props) {
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);

  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [supervisorId, setSupervisorId] = useState<string>('all');

  // date range — 'YYYY-MM-DD' or null for no bound
  const [fromDate, setFromDate] = useState<string | null>(null);
  const [toDate, setToDate] = useState<string | null>(null);

  // date picker modal state
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [datePickerTarget, setDatePickerTarget] = useState<'from' | 'to'>('from');
  const [pickerValue, setPickerValue] = useState<Date>(new Date());

  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [supervisorDropdownOpen, setSupervisorDropdownOpen] = useState(false);

  const requestIdRef = useRef(0);

  const fetchRows = useCallback(
    async (opts: {
      search: string;
      status: StatusFilter;
      supervisorId: string;
      from: string | null;
      to: string | null;
    }) => {
      const reqId = ++requestIdRef.current;

      const params: Record<string, any> = {};
      if (opts.status !== 'All') params.status = STATUS_TO_API[opts.status];
      if (opts.supervisorId !== 'all') params.supervisorId = opts.supervisorId;
      if (opts.from) params.from = opts.from;
      if (opts.to) params.to = opts.to;
      const q = opts.search.trim();
      if (q) params.search = q;

      try {
        const res = await listAttendance(params);
        if (reqId !== requestIdRef.current) return;
        if (!res.ok) throw new Error(res.error || 'Failed to load attendance');
        setError(null);
        setRows(res.data ?? []);
      } catch (e: any) {
        if (reqId !== requestIdRef.current) return;
        setError(e?.message || 'Failed to load attendance');
      }
    },
    []
  );

  useEffect(() => {
    (async () => {
      const supRes = await listSupervisors();
      if (supRes.ok) setSupervisors(supRes.data ?? []);
    })();
  }, []);

  useEffect(() => {
    (async () => {
      await fetchRows({
        search,
        status: statusFilter,
        supervisorId,
        from: fromDate,
        to: toDate,
      });
      setInitialLoading(false);
    })();
  }, [fetchRows, search, statusFilter, supervisorId, fromDate, toDate]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchRows({
      search,
      status: statusFilter,
      supervisorId,
      from: fromDate,
      to: toDate,
    });
    setRefreshing(false);
  };

  const totalRecords = rows.length;
  const visibleRows = rows.slice(0, visibleCount);
  const hasMore = visibleCount < rows.length;

  const handleSearch = (text: string) => {
    setSearch(text);
    setVisibleCount(PAGE_SIZE);
  };

  const resetPaging = () => setVisibleCount(PAGE_SIZE);

  const supervisorFilterLabel = useMemo(() => {
    if (supervisorId === 'all') return 'All Sup.';
    const found = supervisors.find((s) => String(s.id) === String(supervisorId));
    if (!found) return 'All Sup.';
    return found.name.split(' ')[0];
  }, [supervisorId, supervisors]);

  // ---------- date picker handlers ----------
  const openDatePicker = (target: 'from' | 'to') => {
    setDatePickerTarget(target);
    const current = target === 'from' ? fromDate : toDate;
    setPickerValue(current ? new Date(current + 'T00:00:00') : new Date());
    setDatePickerOpen(true);
  };

  const onAndroidDateChange = (event: DateTimePickerEvent, selected?: Date) => {
    setDatePickerOpen(false);
    if (event.type !== 'set' || !selected) return;
    applyPickedDate(selected);
  };

  const onIosDateChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (selected) setPickerValue(selected);
  };

  const applyPickedDate = (d: Date) => {
    const ymd = toYmd(d);
    if (datePickerTarget === 'from') {
      setFromDate(ymd);
      if (toDate && ymd > toDate) setToDate(ymd); // keep range valid
    } else {
      setToDate(ymd);
      if (fromDate && ymd < fromDate) setFromDate(ymd);
    }
    setVisibleCount(PAGE_SIZE);
    setDatePickerOpen(false);
  };

  const clearDateRange = () => {
    setFromDate(null);
    setToDate(null);
    setVisibleCount(PAGE_SIZE);
  };

  const dateRangeLabel = useMemo(() => {
    if (!fromDate && !toDate) return 'Any date';
    if (fromDate && toDate) return `${prettyDate(fromDate)} – ${prettyDate(toDate)}`;
    if (fromDate) return `From ${prettyDate(fromDate)}`;
    return `Until ${prettyDate(toDate)}`;
  }, [fromDate, toDate]);

  // ---------- initial loading only ----------
  if (initialLoading) {
    return (
      <View style={styles.container}>
        <AppHeader name={user.name} role={user.role} onLogout={onLogout} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#2563eb" />
          <Text style={styles.loadingText}>Loading attendance...</Text>
        </View>
      </View>
    );
  }

  if (error && rows.length === 0) {
    return (
      <View style={styles.container}>
        <AppHeader name={user.name} role={user.role} onLogout={onLogout} />
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={48} color="#dc2626" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={onRefresh}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AppHeader name={user.name} role={user.role} onLogout={onLogout} />

      <View style={styles.contentWrap}>
        <Text style={styles.title}>Attendance Records</Text>
        <Text style={styles.subtitle}>
          {totalRecords} record{totalRecords === 1 ? '' : 's'}
        </Text>

        {/* Search + filters row */}
        <View style={styles.searchFilterRow}>
          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={18} color="#9ca3af" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search..."
              placeholderTextColor="#9ca3af"
              value={search}
              onChangeText={handleSearch}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => handleSearch('')}>
                <Ionicons name="close-circle" size={16} color="#9ca3af" />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={styles.filterBtn}
            onPress={() => setStatusDropdownOpen(true)}
          >
            <Text style={styles.filterBtnText} numberOfLines={1}>
              {statusFilter}
            </Text>
            <Ionicons name="chevron-down" size={14} color="#374151" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.filterBtn}
            onPress={() => setSupervisorDropdownOpen(true)}
          >
            <Text style={styles.filterBtnText} numberOfLines={1}>
              {supervisorFilterLabel}
            </Text>
            <Ionicons name="chevron-down" size={14} color="#374151" />
          </TouchableOpacity>
        </View>

        {/* Date range row */}
        <View style={styles.dateRow}>
          <TouchableOpacity
            style={styles.dateBtn}
            onPress={() => openDatePicker('from')}
          >
            <Ionicons name="calendar-outline" size={14} color="#2563eb" />
            <Text style={styles.dateBtnText} numberOfLines={1}>
              {fromDate ? prettyDate(fromDate) : 'From'}
            </Text>
          </TouchableOpacity>

          <Ionicons name="arrow-forward" size={14} color="#9ca3af" />

          <TouchableOpacity
            style={styles.dateBtn}
            onPress={() => openDatePicker('to')}
          >
            <Ionicons name="calendar-outline" size={14} color="#2563eb" />
            <Text style={styles.dateBtnText} numberOfLines={1}>
              {toDate ? prettyDate(toDate) : 'To'}
            </Text>
          </TouchableOpacity>

          {(fromDate || toDate) && (
            <TouchableOpacity
              style={styles.clearDateBtn}
              onPress={clearDateRange}
            >
              <Ionicons name="close" size={14} color="#dc2626" />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        >
          {visibleRows.length === 0 ? (
            <Text style={styles.emptyText}>No attendance records found.</Text>
          ) : (
            visibleRows.map((row) => {
              const statusLabel =
                STATUS_LABEL[row.status as ApiStatus] ?? row.status;
              const color = STATUS_COLORS[statusLabel] ?? '#6b7280';
              const bg = STATUS_BG[statusLabel] ?? '#f3f4f6';

              return (
                <TouchableOpacity
                  key={row.id}
                  style={styles.row}
                  activeOpacity={0.75}
                  onPress={() =>
                    onOpenEmployeeHistory(
                      String(row.userId),
                      row.employeeName ?? 'Employee'
                    )
                  }
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {initials(row.employeeName)}
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <View style={styles.rowTop}>
                      <Text style={styles.empName} numberOfLines={1}>
                        {row.employeeName ?? 'Unknown'}
                      </Text>
                      <View
                        style={[styles.statusBadge, { backgroundColor: bg }]}
                      >
                        <Text style={[styles.statusBadgeText, { color }]}>
                          {statusLabel}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.empMeta} numberOfLines={1}>
                      {row.employeeCode ?? '—'} • {formatDate(row.date)}
                    </Text>

                    <Text style={styles.supervisorLine} numberOfLines={1}>
                      Supervisor: {row.supervisorName ?? 'Unassigned'}
                    </Text>

                    <View style={styles.timeRow}>
                      <Ionicons name="log-in-outline" size={12} color="#9ca3af" />
                      <Text style={styles.timeLabel}>
                        In {formatTime(row.clockIn)}
                      </Text>
                      <Ionicons
                        name="log-out-outline"
                        size={12}
                        color="#9ca3af"
                        style={{ marginLeft: 10 }}
                      />
                      <Text style={styles.timeLabel}>
                        Out {formatTime(row.clockOut)}
                      </Text>
                      <Text style={styles.hoursLabel}>
                        {row.hours != null ? `${row.hours}h` : '—'}
                      </Text>
                    </View>
                  </View>

                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color="#c4c8d0"
                    style={{ marginLeft: 6, marginTop: 4 }}
                  />
                </TouchableOpacity>
              );
            })
          )}

          {hasMore && (
            <TouchableOpacity
              style={styles.loadMoreBtn}
              onPress={() => setVisibleCount((c) => c + PAGE_SIZE)}
              activeOpacity={0.8}
            >
              <Text style={styles.loadMoreText}>
                Load More ({rows.length - visibleCount} remaining)
              </Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </View>

      {/* Status filter dropdown */}
      <Modal
        visible={statusDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setStatusDropdownOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setStatusDropdownOpen(false)}
        >
          <Pressable style={styles.modalCard}>
            <Text style={styles.modalTitle}>Filter by Status</Text>
            {STATUS_OPTIONS.map((s) => {
              const active = statusFilter === s;
              return (
                <TouchableOpacity
                  key={s}
                  style={styles.modalRow}
                  onPress={() => {
                    setStatusFilter(s);
                    setStatusDropdownOpen(false);
                    resetPaging();
                  }}
                >
                  <Text
                    style={[
                      styles.modalRowText,
                      active && styles.modalRowTextActive,
                    ]}
                  >
                    {s}
                  </Text>
                  {active && (
                    <Ionicons name="checkmark" size={18} color="#2563eb" />
                  )}
                </TouchableOpacity>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Supervisor filter dropdown */}
      <Modal
        visible={supervisorDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSupervisorDropdownOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSupervisorDropdownOpen(false)}
        >
          <Pressable style={styles.modalCard}>
            <Text style={styles.modalTitle}>Filter by Supervisor</Text>
            <ScrollView
              style={{ maxHeight: 340 }}
              showsVerticalScrollIndicator={false}
            >
              <TouchableOpacity
                style={styles.modalRow}
                onPress={() => {
                  setSupervisorId('all');
                  setSupervisorDropdownOpen(false);
                  resetPaging();
                }}
              >
                <Text
                  style={[
                    styles.modalRowText,
                    supervisorId === 'all' && styles.modalRowTextActive,
                  ]}
                >
                  All
                </Text>
                {supervisorId === 'all' && (
                  <Ionicons name="checkmark" size={18} color="#2563eb" />
                )}
              </TouchableOpacity>

              {supervisors.map((sup) => {
                const active = String(supervisorId) === String(sup.id);
                return (
                  <TouchableOpacity
                    key={sup.id}
                    style={styles.modalRow}
                    onPress={() => {
                      setSupervisorId(String(sup.id));
                      setSupervisorDropdownOpen(false);
                      resetPaging();
                    }}
                  >
                    <Text
                      style={[
                        styles.modalRowText,
                        active && styles.modalRowTextActive,
                      ]}
                    >
                      {sup.name}
                    </Text>
                    {active && (
                      <Ionicons name="checkmark" size={18} color="#2563eb" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Date picker modal */}
      <Modal
        visible={datePickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDatePickerOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setDatePickerOpen(false)}
        >
          <Pressable style={styles.dateModalCard}>
            <Text style={styles.modalTitle}>
              {datePickerTarget === 'from' ? 'From date' : 'To date'}
            </Text>

           <DateTimePicker
  value={pickerValue}
  mode="date"
  display={Platform.OS === 'ios' ? 'inline' : 'default'}
  onValueChange={(event, selected) => {
    if (selected) setPickerValue(selected);
  }}
  onDismiss={() => setDatePickerOpen(false)}
/>

            {Platform.OS === 'ios' && (
              <View style={styles.dateModalActions}>
                <TouchableOpacity
                  style={styles.dateModalCancel}
                  onPress={() => setDatePickerOpen(false)}
                >
                  <Text style={styles.dateModalCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dateModalConfirm}
                  onPress={() => applyPickedDate(pickerValue)}
                >
                  <Text style={styles.dateModalConfirmText}>Set date</Text>
                </TouchableOpacity>
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },
  contentWrap: { flex: 1, paddingHorizontal: 20, paddingTop: 16 },

  title: { fontSize: 22, fontWeight: '800', color: '#1a1a2e' },
  subtitle: { fontSize: 12, color: '#6b7280', marginTop: 2, marginBottom: 12 },

  searchFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#111827', padding: 0 },

  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    maxWidth: 110,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  filterBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
    flexShrink: 1,
  },

  // date range row
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  dateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  dateBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
    flexShrink: 1,
  },
  clearDateBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  list: { flex: 1 },
  listContent: { paddingBottom: 24 },

  emptyText: {
    fontSize: 13,
    color: '#9ca3af',
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 20,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  avatarText: { fontSize: 11, fontWeight: '800', color: '#2563eb' },

  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  empName: { fontSize: 13, fontWeight: '700', color: '#1a1a2e', flex: 1 },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  statusBadgeText: { fontSize: 10, fontWeight: '700' },

  empMeta: { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  supervisorLine: {
    fontSize: 11,
    fontWeight: '600',
    color: '#7c3aed',
    marginTop: 2,
  },

  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  timeLabel: { fontSize: 11, color: '#374151', fontWeight: '600' },
  hoursLabel: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '700',
    marginLeft: 'auto',
  },

  loadMoreBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 4,
    marginBottom: 8,
  },
  loadMoreText: { fontSize: 13, fontWeight: '700', color: '#2563eb' },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 18,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1a1a2e',
    marginBottom: 12,
  },
  modalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  modalRowText: { fontSize: 14, color: '#374151', fontWeight: '600' },
  modalRowTextActive: { color: '#2563eb', fontWeight: '800' },

  // date picker modal
  dateModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 18,
  },
  dateModalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 8,
  },
  dateModalCancel: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#f3f4f6',
  },
  dateModalCancelText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  dateModalConfirm: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#2563eb',
  },
  dateModalConfirmText: { fontSize: 13, fontWeight: '700', color: '#fff' },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  loadingText: { marginTop: 10, color: '#6b7280', fontSize: 13 },
  errorText: { marginTop: 12, color: '#dc2626', textAlign: 'center', fontSize: 14 },
  retryBtn: {
    marginTop: 16,
    backgroundColor: '#2563eb',
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  retryText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});