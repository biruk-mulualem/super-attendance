import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  Switch,
  ActivityIndicator,
  Keyboard,
  Modal,
  Pressable,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import AppHeader from '../../components/AppHeader';
import type { LoggedInUser } from '../dashboard/DashboardPage';
import { getSettings, updateSettings } from '../../services/settingService';

type Props = {
  user: LoggedInUser;
  onLogout?: () => void;
};

// ============================================================================
// STABLE SUB-COMPONENTS
// ============================================================================

function Section({
  icon,
  title,
  color,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.sectionHeader}>
        <View style={[styles.sectionIcon, { backgroundColor: color + '15' }]}>
          <Ionicons name={icon} size={16} color={color} />
        </View>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  hint,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'number-pad' | 'phone-pad';
  hint?: string;
}) {
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9ca3af"
        keyboardType={keyboardType ?? 'default'}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </>
  );
}

function ToggleRow({
  label,
  description,
  value,
  onValueChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {description ? (
          <Text style={styles.toggleDesc}>{description}</Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: '#d1d5db', true: '#2563eb' }}
        thumbColor="#fff"
      />
    </View>
  );
}

// Convert "HH:MM" -> Date on today, using 24h parsing.
function hhmmToDate(hhmm: string | null | undefined): Date {
  const fallback = 8; // 08:00 default
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((hhmm || '').trim());
  const d = new Date();
  if (m) {
    d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  } else {
    d.setHours(fallback, 0, 0, 0);
  }
  return d;
}

function dateToHHMM(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function TimeField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (hhmm: string) => void;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const [temp, setTemp] = useState<Date>(() => hhmmToDate(value));

  const display = value || 'Set time';

  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        style={styles.timeInput}
        onPress={() => {
          setTemp(hhmmToDate(value));
          setOpen(true);
        }}
      >
        <Text style={{ color: value ? '#111827' : '#9ca3af', fontSize: 14 }}>
          {display}
        </Text>
        <Ionicons name="time-outline" size={18} color="#2563eb" />
      </TouchableOpacity>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.modalCard}>
            <Text style={styles.modalTitle}>{label}</Text>

            <DateTimePicker
              value={temp}
              mode="time"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              is24Hour={true}
              onValueChange={(_event, selected) => {
                if (!selected) return;
                if (Platform.OS === 'ios') {
                  setTemp(selected);
                } else {
                  onChange(dateToHHMM(selected));
                  setOpen(false);
                }
              }}
              onDismiss={() => setOpen(false)}
            />

            {Platform.OS === 'ios' && (
              <View style={styles.timeActions}>
                <TouchableOpacity
                  style={styles.timeCancel}
                  onPress={() => setOpen(false)}
                >
                  <Text style={styles.timeCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.timeConfirm}
                  onPress={() => {
                    onChange(dateToHHMM(temp));
                    setOpen(false);
                  }}
                >
                  <Text style={styles.timeConfirmText}>Set</Text>
                </TouchableOpacity>
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

// ============================================================================
// PAGE
// ============================================================================

export default function SettingsPage({ user, onLogout }: Props) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Company
  const [companyName, setCompanyName] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // Location
  const [geofenceRadius, setGeofenceRadius] = useState('');

  // Employee
  const [defaultPassword, setDefaultPassword] = useState('');
  const [autoAssignSupervisor, setAutoAssignSupervisor] = useState(false);

  // Attendance
  const [shiftStart, setShiftStart] = useState('');
  const [shiftEnd, setShiftEnd] = useState('');
  const [graceMinutes, setGraceMinutes] = useState('');
  const [autoCheckout, setAutoCheckout] = useState(false);
  const [requireSelfie, setRequireSelfie] = useState(false);
  const [requireLocation, setRequireLocation] = useState(false);

  // Notifications
  const [lateAlerts, setLateAlerts] = useState(false);
  const [leaveNotifications, setLeaveNotifications] = useState(false);

  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await getSettings();
      if (!res.ok || !res.data) {
        throw new Error(res.error || 'Failed to load settings');
      }
      const s = res.data;
      setCompanyName(s.companyName ?? '');
      setContactPhone(s.contactPhone ?? '');
      setGeofenceRadius(
        s.geofenceRadiusM != null ? String(s.geofenceRadiusM) : ''
      );
      setDefaultPassword(s.defaultPassword ?? '');
      setAutoAssignSupervisor(!!s.autoAssignSupervisor);
      setShiftStart(s.shiftStart ?? '');
      setShiftEnd(s.shiftEnd ?? '');
      setGraceMinutes(s.graceMinutes != null ? String(s.graceMinutes) : '');
      setAutoCheckout(!!s.autoCheckout);
      setRequireSelfie(!!s.requireSelfie);
      setRequireLocation(!!s.requireLocation);
      setLateAlerts(!!s.lateAlerts);
      setLeaveNotifications(!!s.leaveNotifications);
    } catch (e: any) {
      setLoadError(e?.message || 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toMin = (hhmm: string) => {
    const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
    if (!m) return NaN;
    return Number(m[1]) * 60 + Number(m[2]);
  };

  const handleSave = async () => {
    Keyboard.dismiss();

    if (!shiftStart.trim() || !shiftEnd.trim()) {
      Alert.alert('Missing fields', 'Please set shift start and end.');
      return;
    }

    const sMin = toMin(shiftStart);
    const eMin = toMin(shiftEnd);
    if (Number.isNaN(sMin) || Number.isNaN(eMin)) {
      Alert.alert('Invalid shift', 'Shift times must be valid 24-hour times.');
      return;
    }
    if (sMin >= eMin) {
      Alert.alert('Invalid shift', 'Shift start must be before shift end.');
      return;
    }

    const radius = Number(geofenceRadius);
    if (!geofenceRadius.trim() || Number.isNaN(radius) || radius < 0) {
      Alert.alert('Invalid radius', 'Geofence radius must be a number.');
      return;
    }
    const grace = Number(graceMinutes);
    if (!graceMinutes.trim() || Number.isNaN(grace) || grace < 0) {
      Alert.alert('Invalid grace period', 'Grace period must be a number.');
      return;
    }

    setSaving(true);
    try {
      const res = await updateSettings({
        companyName: companyName.trim(),
        contactPhone: contactPhone.trim(),
        geofenceRadiusM: radius,
        defaultPassword: defaultPassword.trim(),
        autoAssignSupervisor,
        shiftStart: shiftStart.trim(),
        shiftEnd: shiftEnd.trim(),
        graceMinutes: grace,
        autoCheckout,
        requireSelfie,
        requireLocation,
        lateAlerts,
        leaveNotifications,
      });

      if (!res.ok) {
        Alert.alert('Save failed', res.error ?? 'Unknown error');
        return;
      }

      Alert.alert('Settings saved', 'Your changes have been saved.');
    } finally {
      setSaving(false);
    }
  };

  // ---------- loading state ----------
  if (loading) {
    return (
      <View style={styles.container}>
        <AppHeader name={user.name} role={user.role} onLogout={onLogout} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#2563eb" />
          <Text style={styles.loadingText}>Loading settings...</Text>
        </View>
      </View>
    );
  }

  // ---------- error state ----------
  if (loadError) {
    return (
      <View style={styles.container}>
        <AppHeader name={user.name} role={user.role} onLogout={onLogout} />
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={48} color="#dc2626" />
          <Text style={styles.errorText}>{loadError}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={load}>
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
        <View style={styles.topBar}>
          <Text style={styles.title}>Settings</Text>
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={handleSave}
            disabled={saving}
          >
            <Ionicons
              name={saving ? 'hourglass-outline' : 'checkmark-circle-outline'}
              size={18}
              color="#fff"
            />
            <Text style={styles.saveBtnText}>
              {saving ? 'Saving' : 'Save'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingBottom: 60 }}
        >
          <Section icon="business-outline" title="Company" color="#2563eb">
            <Field
              label="Company Name"
              value={companyName}
              onChangeText={setCompanyName}
            />
            <Field
              label="Contact Phone"
              value={contactPhone}
              onChangeText={setContactPhone}
              keyboardType="phone-pad"
            />
          </Section>

          <Section icon="location-outline" title="Location" color="#0891b2">
            <Field
              label="Geofence Radius (meters)"
              value={geofenceRadius}
              onChangeText={setGeofenceRadius}
              keyboardType="number-pad"
              hint="Allowed distance around each employee's assigned location. Used at check-in to verify they are within this radius."
            />
          </Section>

          <Section icon="people-outline" title="Employee" color="#7c3aed">
            <Field
              label="Default Password for New Employees"
              value={defaultPassword}
              onChangeText={setDefaultPassword}
              hint="Used when admin creates a new employee"
            />
            <ToggleRow
              label="Auto-assign supervisor"
              description="Automatically assign new employees to a supervisor based on region"
              value={autoAssignSupervisor}
              onValueChange={setAutoAssignSupervisor}
            />
          </Section>

          <Section icon="calendar-outline" title="Attendance" color="#059669">
            <View style={styles.row}>
              <View style={styles.col}>
                <TimeField
                  label="Shift Start"
                  value={shiftStart}
                  onChange={setShiftStart}
                />
              </View>
              <View style={styles.col}>
                <TimeField
                  label="Shift End"
                  value={shiftEnd}
                  onChange={setShiftEnd}
                />
              </View>
            </View>
            <Field
              label="Grace Period (minutes)"
              value={graceMinutes}
              onChangeText={setGraceMinutes}
              keyboardType="number-pad"
              hint="Employees checking in within this window are On Time"
            />
            <ToggleRow
              label="Auto check-out at shift end"
              description="Employees are automatically checked out at shift end"
              value={autoCheckout}
              onValueChange={setAutoCheckout}
            />
            <ToggleRow
              label="Require selfie on check-in"
              description="Employee must take a selfie before check-in"
              value={requireSelfie}
              onValueChange={setRequireSelfie}
            />
            <ToggleRow
              label="Require location on check-in"
              description="Employee must be within the geofence radius of their assigned location"
              value={requireLocation}
              onValueChange={setRequireLocation}
            />
          </Section>

          <Section
            icon="notifications-outline"
            title="Notifications"
            color="#d97706"
          >
            <ToggleRow
              label="Late alerts"
              description="Notify supervisors when a team member is late"
              value={lateAlerts}
              onValueChange={setLateAlerts}
            />
            <ToggleRow
              label="Leave requests"
              description="Notify supervisors of new leave requests"
              value={leaveNotifications}
              onValueChange={setLeaveNotifications}
            />
          </Section>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },
  contentWrap: { flex: 1, paddingHorizontal: 20, paddingTop: 12 },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: { fontSize: 22, fontWeight: '800', color: '#1a1a2e' },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#059669',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  saveBtnText: { color: '#fff', fontSize: 13, fontWeight: '800' },

  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  sectionIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1a1a2e',
    letterSpacing: 0.3,
  },

  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },

  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#f9fafb',
  },
  hint: { fontSize: 11, color: '#6b7280', marginTop: 6, lineHeight: 16 },

  timeInput: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#f9fafb',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 42,
  },

  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
    marginTop: 8,
  },
  toggleLabel: { fontSize: 13, fontWeight: '700', color: '#1a1a2e' },
  toggleDesc: { fontSize: 11, color: '#6b7280', marginTop: 2, lineHeight: 16 },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: { marginTop: 10, color: '#6b7280', fontSize: 13 },
  errorText: {
    marginTop: 12,
    color: '#dc2626',
    textAlign: 'center',
    fontSize: 14,
  },
  retryBtn: {
    marginTop: 16,
    backgroundColor: '#2563eb',
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  retryText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  // Time picker modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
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
  timeActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 8,
  },
  timeCancel: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#f3f4f6',
  },
  timeCancelText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  timeConfirm: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#2563eb',
  },
  timeConfirmText: { fontSize: 13, fontWeight: '700', color: '#fff' },
});