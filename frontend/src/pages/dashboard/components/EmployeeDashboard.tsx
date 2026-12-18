import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import type { LoggedInUser } from '../DashboardPage';
import { myHistory } from '../../../services/attendanceService';
import { getSettings } from '../../../services/settingService';
import { me } from '../../../services/authService';

type Props = {
  user: LoggedInUser;
  onOpenHistory?: () => void;
  onOpenCheckIn?: () => void;
};

const REFRESH_MS = 60 * 1000; // 1 minute
const LOCATION_REFRESH_MS = 60 * 1000;

const STATUS_LABEL: Record<string, string> = {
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

type TodayRecord = {
  id: number | string;
  date: string;
  clockIn: string | null;
  clockOut: string | null;
  status: string; // lowercase from API
};

export default function EmployeeDashboard({
  user,
  onOpenHistory,
  onOpenCheckIn,
}: Props) {
  // ---- location state ----
  const [locationText, setLocationText] = useState('Checking location...');
  const [coordsText, setCoordsText] = useState('');
  const [locationOff, setLocationOff] = useState(false);
  const [refreshingLoc, setRefreshingLoc] = useState(false);

  // ---- today's attendance + settings ----
  const [todayRecord, setTodayRecord] = useState<TodayRecord | null>(null);
  const [loadingAttendance, setLoadingAttendance] = useState(true);
  const [settings, setSettings] = useState<any | null>(null);

  // ---- supervisor name (refreshed from /auth/me if cached user is stale) ----
  const [supervisorName, setSupervisorName] = useState<string | null>(
    (user as any).supervisorName ?? null
  );

  useEffect(() => {
    // If the prop already carries the name, just sync it.
    if ((user as any).supervisorName) {
      setSupervisorName((user as any).supervisorName);
      return;
    }

    // Otherwise the cached user predates the `supervisorName` field.
    // Fetch the fresh profile from /auth/me once.
    (async () => {
      try {
        const fresh = await me();
        const name =
          (fresh as any)?.supervisorName ??
          (fresh as any)?.data?.supervisorName ??
          null;
        if (name) {
          setSupervisorName(name);
          // Persist the refreshed user so the next session doesn't need this call.
          try {
            await SecureStore.setItemAsync('user', JSON.stringify(fresh));
          } catch {
            /* ignore */
          }
        }
      } catch {
        /* ignore — will show "Unassigned" */
      }
    })();
  }, [user]);

  // ---------- read device location ----------
  const readLocation = useCallback(async () => {
    setRefreshingLoc(true);
    try {
      const servicesOn = await Location.hasServicesEnabledAsync();
      if (!servicesOn) {
        setLocationOff(true);
        setLocationText('Unavailable — location is off');
        setCoordsText('');
        return;
      }

      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) {
        setLocationOff(true);
        setLocationText('Unavailable — location permission denied');
        setCoordsText('');
        return;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const lat = loc.coords.latitude.toFixed(4);
      const lng = loc.coords.longitude.toFixed(4);
      setCoordsText(`${lat}, ${lng}`);
      setLocationOff(false);

      try {
        const places = await Location.reverseGeocodeAsync({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        });
        const p = places[0];
        const city =
          [p?.city, p?.region].filter(Boolean).join(', ') ||
          p?.subregion ||
          'Unknown';
        setLocationText(city);
      } catch {
        setLocationText('Unknown city');
      }
    } catch {
      setLocationOff(true);
      setLocationText('Unavailable — location is off');
      setCoordsText('');
    } finally {
      setRefreshingLoc(false);
    }
  }, []);

  useEffect(() => {
    readLocation();
    const timer = setInterval(readLocation, LOCATION_REFRESH_MS);
    return () => clearInterval(timer);
  }, [readLocation]);

  // ---------- load today's attendance + settings ----------
  const loadAttendance = useCallback(async () => {
    setLoadingAttendance(true);
    try {
      const today = todayYmd();
      const [attRes, setRes] = await Promise.all([
        myHistory({ from: today, to: today }),
        getSettings(),
      ]);

      if (attRes.ok && Array.isArray(attRes.data) && attRes.data.length > 0) {
        const row: any = attRes.data[0];
        setTodayRecord({
          id: row.id,
          date: row.date,
          clockIn: row.clockIn ?? null,
          clockOut: row.clockOut ?? null,
          status: row.status,
        });
      } else {
        setTodayRecord(null);
      }

      if (setRes.ok) setSettings(setRes.data ?? null);
    } finally {
      setLoadingAttendance(false);
    }
  }, []);

  useEffect(() => {
    loadAttendance();
    const timer = setInterval(loadAttendance, REFRESH_MS);
    return () => clearInterval(timer);
  }, [loadAttendance]);

  // ---------- derived ----------
  const shiftStart = settings?.shiftStart ?? null;
  const shiftEnd = settings?.shiftEnd ?? null;
  const autoCheckout = settings?.autoCheckout ?? true;

  const statusLabel = todayRecord
    ? STATUS_LABEL[todayRecord.status] ?? todayRecord.status
    : 'Not Checked In';
  const statusColor = todayRecord
    ? STATUS_COLORS[statusLabel] ?? '#6b7280'
    : '#9ca3af';
  const hasCheckedIn = !!todayRecord;

  const shiftLabel =
    shiftStart && shiftEnd
      ? `${shiftStart} - ${shiftEnd}`
      : shiftStart ?? shiftEnd ?? '—';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.name}>{user.name}</Text>
      <Text style={styles.subText}>
        {(user as any).employeeCode ?? '—'}
        {(user as any).department ? ` • ${(user as any).department}` : ''}
      </Text>

      <View style={styles.infoCard}>
        <InfoRow
          icon="person-outline"
          label="Supervisor"
          value={supervisorName ?? 'Unassigned'}
        />
        <InfoRow
          icon="map-outline"
          label="Sales Region"
          value={user.salesRegion ?? '—'}
        />

        <View style={styles.infoRow}>
          <Ionicons
            name="location-outline"
            size={16}
            color="#6b7280"
            style={{ marginRight: 8 }}
          />
          <Text style={styles.infoLabel}>Current Location</Text>
          <Text
            style={[styles.infoValue, locationOff && styles.locOff]}
            numberOfLines={1}
          >
            {locationText}
          </Text>
          <TouchableOpacity
            onPress={readLocation}
            disabled={refreshingLoc}
            style={styles.refreshBtn}
          >
            <Ionicons
              name={refreshingLoc ? 'hourglass-outline' : 'refresh-outline'}
              size={18}
              color="#2563eb"
            />
          </TouchableOpacity>
        </View>

        {!!coordsText && (
          <InfoRow icon="navigate-outline" label="GPS" value={coordsText} />
        )}
        <InfoRow icon="time-outline" label="Shift" value={shiftLabel} />
      </View>

      <View style={styles.punchCard}>
        <View style={styles.punchHeader}>
          <Text style={styles.punchTitle}>Today's Attendance</Text>
          <View
            style={[
              styles.statusBadge,
              hasCheckedIn && { backgroundColor: statusColor + '15' },
            ]}
          >
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusText, { color: statusColor }]}>
              {statusLabel}
            </Text>
          </View>
        </View>

        {loadingAttendance ? (
          <View style={{ alignItems: 'center', paddingVertical: 20 }}>
            <ActivityIndicator size="small" color="#2563eb" />
          </View>
        ) : (
          <>
            <View style={styles.timeRow}>
              <View style={styles.timeCol}>
                <Text style={styles.timeLabel}>Check In</Text>
                <Text style={styles.timeValue}>
                  {hasCheckedIn ? formatTime(todayRecord!.clockIn) : '--:--'}
                </Text>
              </View>
              <View style={styles.timeDivider} />
              <View style={styles.timeCol}>
                <Text style={styles.timeLabel}>
                  {autoCheckout ? 'Auto Check Out' : 'Shift End'}
                </Text>
                <Text style={styles.timeValue}>{shiftEnd ?? '--:--'}</Text>
              </View>
              <View style={styles.timeDivider} />
              <View style={styles.timeCol}>
                <Text style={styles.timeLabel}>Status</Text>
                <Text style={[styles.timeValue, { color: statusColor }]}>
                  {hasCheckedIn ? statusLabel : '—'}
                </Text>
              </View>
            </View>

            {hasCheckedIn ? (
              <View style={styles.checkedInBox}>
                <Ionicons name="checkmark-circle" size={18} color="#059669" />
                <Text style={styles.checkedInText}>
                  You have checked in today at {formatTime(todayRecord!.clockIn)}.
                </Text>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.punchBtn}
                onPress={() => onOpenCheckIn?.()}
              >
                <Ionicons name="log-in-outline" size={18} color="#fff" />
                <Text style={styles.punchBtnText}>Check In</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      <TouchableOpacity
        style={styles.historyBtn}
        onPress={() => onOpenHistory?.()}
      >
        <Ionicons name="calendar-outline" size={18} color="#2563eb" />
        <Text style={styles.historyBtnText}>My Attendance History</Text>
        <Ionicons name="chevron-forward" size={18} color="#2563eb" />
      </TouchableOpacity>
    </ScrollView>
  );
}

function InfoRow({
  icon,
  label,
  value,
  valueStyle,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  valueStyle?: any;
}) {
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={16} color="#6b7280" style={{ marginRight: 8 }} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, valueStyle]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },
  content: { paddingBottom: 40 },
  name: { fontSize: 24, fontWeight: '800', color: '#1a1a2e' },
  subText: { fontSize: 13, color: '#6b7280', marginTop: 2, marginBottom: 16 },

  infoCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  infoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
  infoLabel: { fontSize: 12, color: '#6b7280', width: 110 },
  infoValue: { fontSize: 13, fontWeight: '600', color: '#1a1a2e', flex: 1 },
  locOff: { color: '#d97706' },
  refreshBtn: { marginLeft: 8, padding: 6 },

  punchCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  punchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  punchTitle: { fontSize: 16, fontWeight: '700', color: '#1a1a2e' },

  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  statusText: { fontSize: 12, fontWeight: '700' },

  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  timeCol: { flex: 1, alignItems: 'center' },
  timeLabel: { fontSize: 11, fontWeight: '600', color: '#9ca3af', marginBottom: 4 },
  timeValue: { fontSize: 16, fontWeight: '700', color: '#1a1a2e' },
  timeDivider: { width: 1, height: 32, backgroundColor: '#e5e7eb' },

  punchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 14,
  },
  punchBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },

  checkedInBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ecfdf5',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  checkedInText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#059669',
    flex: 1,
  },

  historyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 10,
  },
  historyBtnText: { flex: 1, fontSize: 14, fontWeight: '700', color: '#2563eb' },
});