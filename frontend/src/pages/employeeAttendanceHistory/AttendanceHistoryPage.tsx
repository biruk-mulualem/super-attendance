import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Pressable,
  Platform,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import type { LoggedInUser } from '../dashboard/DashboardPage';
import { myHistory, listAttendance } from '../../services/attendanceService';
import { SERVER_BASE } from '../../constants/config';

type Props = {
  user: LoggedInUser;
  employeeId?: string;
  employeeName?: string;
  onBack?: () => void;
};

type ApiStatus = 'present' | 'late' | 'absent' | 'on_leave';

type HistoryRow = {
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
  selfieUrl?: string | null;
  checkinCity?: string | null;
  checkinLat?: number | null;
  checkinLng?: number | null;
};

const PAGE_SIZE = 5;

const STATUS_LABEL: Record<ApiStatus, string> = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  on_leave: 'On Leave',
};

const STATUS_OPTIONS = ['All', 'Present', 'Late', 'Absent', 'On Leave'] as const;
type StatusFilter = (typeof STATUS_OPTIONS)[number];

const STATUS_TO_API: Record<Exclude<StatusFilter, 'All'>, ApiStatus> = {
  Present: 'present',
  Late: 'late',
  Absent: 'absent',
  'On Leave': 'on_leave',
};

const STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  Present: { bg: '#ecfdf5', fg: '#059669' },
  Late: { bg: '#fffbeb', fg: '#d97706' },
  Absent: { bg: '#fef2f2', fg: '#dc2626' },
  'On Leave': { bg: '#eff6ff', fg: '#2563eb' },
};

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatHours(hours: number | string | null | undefined): string {
  if (hours == null) return '—';
  const n = typeof hours === 'string' ? Number(hours) : hours;
  if (Number.isNaN(n)) return '—';
  return `${n}h`;
}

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
  return dt.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// Resolve a server-relative "/uploads/..." path to an absolute URL.
function resolveSelfieUri(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `${SERVER_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

export default function AttendanceHistoryPage({
  user,
  employeeId,
  employeeName,
  onBack,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [records, setRecords] = useState<HistoryRow[]>([]);

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');

  const [fromDate, setFromDate] = useState<string | null>(null);
  const [toDate, setToDate] = useState<string | null>(null);

  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [datePickerTarget, setDatePickerTarget] = useState<'from' | 'to'>('from');
  const [pickerValue, setPickerValue] = useState<Date>(new Date());

  // Full-screen selfie viewer
  const [viewerUri, setViewerUri] = useState<string | null>(null);

  const requestIdRef = useRef(0);

  const isViewingOther = Boolean(employeeId);

  const load = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    try {
      setError(null);

      const params: Record<string, any> = {};
      if (statusFilter !== 'All') params.status = STATUS_TO_API[statusFilter];
      if (fromDate) params.from = fromDate;
      if (toDate) params.to = toDate;

      const res = isViewingOther
        ? await listAttendance({ ...params, userId: employeeId })
        : await myHistory({
            ...(fromDate ? { from: fromDate } : {}),
            ...(toDate ? { to: toDate } : {}),
          });

      if (reqId !== requestIdRef.current) return;

      if (!res.ok) {
        throw new Error(res.error || 'Failed to load attendance history');
      }

      let data: HistoryRow[] = res.data ?? [];

      if (!isViewingOther && statusFilter !== 'All') {
        const apiStatus = STATUS_TO_API[statusFilter];
        data = data.filter((r) => r.status === apiStatus);
      }

      setRecords(data);
    } catch (e: any) {
      if (reqId !== requestIdRef.current) return;
      setError(e?.message || 'Failed to load attendance history');
    } finally {
      if (reqId === requestIdRef.current) setLoading(false);
    }
  }, [employeeId, isViewingOther, statusFilter, fromDate, toDate]);

  useEffect(() => {
    setLoading(true);
    setPage(1);
    load();
  }, [load]);

  const filtered = records;

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  const goTo = (p: number) => setPage(Math.min(Math.max(1, p), totalPages));

  const openDatePicker = (target: 'from' | 'to') => {
    setDatePickerTarget(target);
    const current = target === 'from' ? fromDate : toDate;
    setPickerValue(current ? new Date(current + 'T00:00:00') : new Date());
    setDatePickerOpen(true);
  };

  const applyPickedDate = (d: Date) => {
    const ymd = toYmd(d);
    if (datePickerTarget === 'from') {
      setFromDate(ymd);
      if (toDate && ymd > toDate) setToDate(ymd);
    } else {
      setToDate(ymd);
      if (fromDate && ymd < fromDate) setFromDate(ymd);
    }
    setPage(1);
    setDatePickerOpen(false);
  };

  const clearDateRange = () => {
    setFromDate(null);
    setToDate(null);
    setPage(1);
  };

  // ---------- loading ----------
  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.content}>
          {onBack && (
            <TouchableOpacity style={styles.backBtn} onPress={onBack}>
              <Ionicons name="chevron-back" size={20} color="#2563eb" />
              <Text style={styles.backText}>Back</Text>
            </TouchableOpacity>
          )}
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#2563eb" />
            <Text style={styles.loadingText}>Loading history...</Text>
          </View>
        </View>
      </View>
    );
  }

  // ---------- error ----------
  if (error) {
    return (
      <View style={styles.container}>
        <View style={styles.content}>
          {onBack && (
            <TouchableOpacity style={styles.backBtn} onPress={onBack}>
              <Ionicons name="chevron-back" size={20} color="#2563eb" />
              <Text style={styles.backText}>Back</Text>
            </TouchableOpacity>
          )}
          <View style={styles.center}>
            <Ionicons name="alert-circle-outline" size={48} color="#dc2626" />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={load}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {onBack && (
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Ionicons name="chevron-back" size={20} color="#2563eb" />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
      )}

      <Text style={styles.title}>
        {isViewingOther
          ? `${employeeName ?? 'Employee'}'s Attendance History`
          : 'My Attendance History'}
      </Text>
      <Text style={styles.subTitle}>
        {isViewingOther
          ? employeeName ?? ''
          : `${user.name}${
              (user as any).employeeCode
                ? ` • ${(user as any).employeeCode}`
                : ''
            }`}
      </Text>

      {/* Status filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsRow}
      >
        {STATUS_OPTIONS.map((s) => (
          <TouchableOpacity
            key={s}
            style={[styles.chip, statusFilter === s && styles.chipActive]}
            onPress={() => {
              setStatusFilter(s);
              setPage(1);
            }}
          >
            <Text
              style={[
                styles.chipText,
                statusFilter === s && styles.chipTextActive,
              ]}
            >
              {s}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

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
          <TouchableOpacity style={styles.clearDateBtn} onPress={clearDateRange}>
            <Ionicons name="close" size={14} color="#dc2626" />
          </TouchableOpacity>
        )}
      </View>

      <Text style={styles.count}>
        {filtered.length} record{filtered.length === 1 ? '' : 's'}
      </Text>

      {pageItems.length === 0 ? (
        <Text style={styles.noData}>No attendance records found.</Text>
      ) : (
        pageItems.map((rec, idx) => {
          const label = STATUS_LABEL[rec.status] ?? rec.status;
          const selfieUri = resolveSelfieUri(rec.selfieUrl);
          return (
            <View key={`${rec.id}-${idx}`} style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.date}>{rec.date}</Text>
                <StatusPill status={label} />
              </View>

              <View style={styles.row}>
                <TimeCol
                  label="In"
                  value={formatTime(rec.clockIn)}
                  icon="log-in-outline"
                />
                <TimeCol
                  label="Out"
                  value={formatTime(rec.clockOut)}
                  icon="log-out-outline"
                />
                <TimeCol
                  label="Hours"
                  value={formatHours(rec.hours)}
                  icon="time-outline"
                />

                {/* Selfie thumbnail (only when the record has one) */}
                {selfieUri ? (
                  <TouchableOpacity
                    style={styles.selfieCol}
                    onPress={() => setViewerUri(selfieUri)}
                    activeOpacity={0.75}
                  >
                    <View style={styles.timeLabelRow}>
                      <Ionicons
                        name="camera-outline"
                        size={12}
                        color="#9ca3af"
                      />
                      <Text style={styles.timeLabel}>Selfie</Text>
                    </View>
                    <Image
                      source={{ uri: selfieUri }}
                      style={styles.selfieThumb}
                    />
                  </TouchableOpacity>
                ) : (
                  <View style={styles.selfieCol}>
                    <View style={styles.timeLabelRow}>
                      <Ionicons
                        name="camera-outline"
                        size={12}
                        color="#d1d5db"
                      />
                      <Text style={[styles.timeLabel, { color: '#d1d5db' }]}>
                        Selfie
                      </Text>
                    </View>
                    <View style={styles.selfiePlaceholder}>
                      <Ionicons
                        name="image-outline"
                        size={16}
                        color="#d1d5db"
                      />
                    </View>
                  </View>
                )}
              </View>
            </View>
          );
        })
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <View style={styles.pagination}>
          <TouchableOpacity
            style={[styles.pageBtn, currentPage === 1 && styles.pageBtnDisabled]}
            onPress={() => goTo(currentPage - 1)}
            disabled={currentPage === 1}
          >
            <Ionicons name="chevron-back" size={18} color="#2563eb" />
          </TouchableOpacity>

          <Text style={styles.pageInfo}>
            Page {currentPage} of {totalPages}
          </Text>

          <TouchableOpacity
            style={[
              styles.pageBtn,
              currentPage === totalPages && styles.pageBtnDisabled,
            ]}
            onPress={() => goTo(currentPage + 1)}
            disabled={currentPage === totalPages}
          >
            <Ionicons name="chevron-forward" size={18} color="#2563eb" />
          </TouchableOpacity>
        </View>
      )}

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
                if (selected) {
                  if (Platform.OS === 'ios') {
                    setPickerValue(selected);
                  } else {
                    applyPickedDate(selected);
                  }
                }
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

      {/* Selfie viewer modal */}
      <Modal
        visible={!!viewerUri}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerUri(null)}
      >
        <Pressable
          style={styles.viewerBackdrop}
          onPress={() => setViewerUri(null)}
        >
          <View style={styles.viewerHeader}>
            <TouchableOpacity onPress={() => setViewerUri(null)}>
              <Ionicons name="close" size={26} color="#fff" />
            </TouchableOpacity>
          </View>
          {viewerUri && (
            <Image
              source={{ uri: viewerUri }}
              style={styles.viewerImage}
              resizeMode="contain"
            />
          )}
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

function TimeCol({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.timeCol}>
      <View style={styles.timeLabelRow}>
        <Ionicons name={icon} size={12} color="#9ca3af" />
        <Text style={styles.timeLabel}>{label}</Text>
      </View>
      <Text style={styles.timeValue}>{value}</Text>
    </View>
  );
}

function StatusPill({ status }: { status: string }) {
  const c = STATUS_STYLE[status] ?? { bg: '#f3f4f6', fg: '#374151' };
  return (
    <View style={[styles.pill, { backgroundColor: c.bg }]}>
      <Text style={[styles.pillText, { color: c.fg }]}>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },
  content: { padding: 20, paddingBottom: 40 },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 10,
  },
  backText: { fontSize: 14, fontWeight: '700', color: '#2563eb' },
  title: { fontSize: 22, fontWeight: '800', color: '#1a1a2e' },
  subTitle: { fontSize: 13, color: '#6b7280', marginTop: 2, marginBottom: 16 },

  chipsRow: { marginBottom: 12 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#e5e7eb',
    marginRight: 8,
  },
  chipActive: { backgroundColor: '#2563eb' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  chipTextActive: { color: '#fff' },

  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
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

  count: { fontSize: 12, color: '#6b7280', marginBottom: 12 },
  noData: {
    fontSize: 13,
    color: '#9ca3af',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 30,
  },

  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  date: { fontSize: 14, fontWeight: '700', color: '#1a1a2e' },

  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  timeCol: { flex: 1 },
  timeLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  timeLabel: { fontSize: 10, fontWeight: '600', color: '#9ca3af' },
  timeValue: { fontSize: 13, fontWeight: '700', color: '#1a1a2e' },

  selfieCol: { marginLeft: 8, alignItems: 'center' },
  selfieThumb: {
    width: 34,
    height: 34,
    borderRadius: 6,
    backgroundColor: '#f3f4f6',
  },
  selfiePlaceholder: {
    width: 34,
    height: 34,
    borderRadius: 6,
    backgroundColor: '#f9fafb',
    alignItems: 'center',
    justifyContent: 'center',
  },

  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  pillText: { fontSize: 10, fontWeight: '700' },

  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    gap: 16,
  },
  pageBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  pageBtnDisabled: { opacity: 0.35 },
  pageInfo: { fontSize: 13, fontWeight: '600', color: '#374151' },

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

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  dateModalCard: {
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

  // Full-screen selfie viewer
  viewerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerHeader: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 2,
  },
  viewerImage: {
    width: '100%',
    height: '80%',
  },
});