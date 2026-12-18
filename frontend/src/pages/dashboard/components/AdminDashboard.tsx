import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { LoggedInUser } from '../DashboardPage';
import { listEmployees } from '../../../services/employeeService';
import { listSupervisors } from '../../../services/supervisorService';
import { todaySummary, totalAttendanceCount } from '../../../services/attendanceService';

type AdminPageKey =
  | 'employees'
  | 'supervisors'
  | 'attendance'
  | 'settings'
  | 'status-present'
  | 'status-late'
  | 'status-absent'
  | 'status-leave';

type Props = {
  user: LoggedInUser;
  onOpenAdminPage?: (page: AdminPageKey) => void;
};

type AttendanceStatus = 'Present' | 'Late' | 'Absent' | 'On Leave';

const STATUS_COLORS: Record<AttendanceStatus, string> = {
  Present: '#059669',
  Late: '#d97706',
  Absent: '#dc2626',
  'On Leave': '#2563eb',
};

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  Present: 'On Time',
  Late: 'Late',
  Absent: 'Absent',
  'On Leave': 'On Leave',
};

const STATUS_PAGE_MAP: Record<AttendanceStatus, AdminPageKey> = {
  Present: 'status-present',
  Late: 'status-late',
  Absent: 'status-absent',
  'On Leave': 'status-leave',
};

export default function AdminDashboard({ user, onOpenAdminPage }: Props) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [employeeCount, setEmployeeCount] = useState(0);
  const [supervisorCount, setSupervisorCount] = useState(0);
  const [totalAttendance, setTotalAttendance] = useState(0);
  const [statusCounts, setStatusCounts] = useState<Record<AttendanceStatus, number>>({
    Present: 0,
    Late: 0,
    Absent: 0,
    'On Leave': 0,
  });

  const loadAll = useCallback(async () => {
    try {
      setError(null);

      const [empRes, supRes, sumRes, cntRes] = await Promise.all([
        listEmployees(),
        listSupervisors(),
        todaySummary(),
        totalAttendanceCount(),
      ]);

      if (!empRes.ok) throw new Error(empRes.error || 'Failed to load employees');
      if (!supRes.ok) throw new Error(supRes.error || 'Failed to load supervisors');
      if (!sumRes.ok) throw new Error(sumRes.error || 'Failed to load summary');
      if (!cntRes.ok) throw new Error(cntRes.error || 'Failed to load attendance count');

      setEmployeeCount(empRes.data.length);
      setSupervisorCount(supRes.data.length);
      setTotalAttendance(cntRes.count);

      const s = sumRes.data || {};
      setStatusCounts({
        Present: s.present ?? 0,
        Late: s.late ?? 0,
        Absent: s.absent ?? 0,
        'On Leave': s.on_leave ?? 0,
      });
    } catch (e: any) {
      setError(e?.message || 'Failed to load data');
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await loadAll();
      setLoading(false);
    })();
  }, [loadAll]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  };

  const go = (page: AdminPageKey, title: string) => {
    if (onOpenAdminPage) onOpenAdminPage(page);
    else Alert.alert(title, 'Coming soon');
  };

  const StatCard = ({
    icon,
    label,
    value,
    color,
    page,
  }: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    value: string | number;
    color: string;
    page: AdminPageKey;
  }) => (
    <TouchableOpacity
      style={styles.statCard}
      onPress={() => go(page, label)}
      activeOpacity={0.8}
    >
      <View style={styles.cardTop}>
        <View style={[styles.iconBox, { backgroundColor: color + '15' }]}>
          <Ionicons name={icon} size={20} color={color} />
        </View>
        <Ionicons name="chevron-forward" size={18} color="#c4c8d0" />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );

  const StatusCard = ({
    status,
    count,
  }: {
    status: AttendanceStatus;
    count: number;
  }) => {
    const color = STATUS_COLORS[status];
    return (
      <TouchableOpacity
        style={styles.statusCard}
        activeOpacity={0.8}
        onPress={() => go(STATUS_PAGE_MAP[status], STATUS_LABELS[status])}
      >
        <View style={[styles.statusDot, { backgroundColor: color }]} />
        <Text style={styles.statusCardValue}>{count}</Text>
        <Text style={styles.statusCardLabel} numberOfLines={1}>
          {STATUS_LABELS[status]}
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
        <TouchableOpacity style={styles.retryBtn} onPress={onRefresh}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <Text style={styles.title}>Admin Overview</Text>
      <Text style={styles.subtitle}>
        {supervisorCount} supervisors • {employeeCount} employees
      </Text>

      <Text style={styles.sectionTitle}>Today's Attendance</Text>
      <View style={styles.statusRow}>
        <StatusCard status="Present" count={statusCounts.Present} />
        <StatusCard status="Late" count={statusCounts.Late} />
        <StatusCard status="Absent" count={statusCounts.Absent} />
        <StatusCard status="On Leave" count={statusCounts['On Leave']} />
      </View>

      <Text style={styles.sectionTitle}>Overview</Text>
      <View style={styles.grid}>
        <StatCard
          icon="people-outline"
          label="Total Employees"
          value={employeeCount}
          color="#2563eb"
          page="employees"
        />
        <StatCard
          icon="person-add-outline"
          label="Supervisors"
          value={supervisorCount}
          color="#7c3aed"
          page="supervisors"
        />
        <StatCard
          icon="calendar-outline"
          label="Attendance Records"
          value={totalAttendance}
          color="#059669"
          page="attendance"
        />
        <StatCard
          icon="settings-outline"
          label="Settings"
          value="Open"
          color="#d97706"
          page="settings"
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },
  content: { paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '800', color: '#1a1a2e' },
  subtitle: { fontSize: 13, color: '#6b7280', marginTop: 2, marginBottom: 16 },

  sectionTitle: {
    fontSize: 15, fontWeight: '700', color: '#374151',
    marginBottom: 10, marginTop: 4,
  },

  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 18,
  },
  statusCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 4 },
  statusCardValue: { fontSize: 18, fontWeight: '800', color: '#1a1a2e' },
  statusCardLabel: { fontSize: 10, fontWeight: '600', color: '#6b7280', marginTop: 2 },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statCard: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconBox: {
    width: 38, height: 38, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  statValue: { fontSize: 20, fontWeight: '800', color: '#1a1a2e' },
  statLabel: { fontSize: 11, fontWeight: '600', color: '#6b7280', marginTop: 2 },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  loadingText: { marginTop: 10, color: '#6b7280', fontSize: 13 },
  errorText: { marginTop: 12, color: '#dc2626', textAlign: 'center', fontSize: 14 },
  retryBtn: {
    marginTop: 16, backgroundColor: '#2563eb',
    paddingVertical: 10, paddingHorizontal: 24, borderRadius: 8,
  },
  retryText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});