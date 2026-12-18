import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import NetInfo from '@react-native-community/netinfo';
import JailMonkey from 'jail-monkey';
import type { LoggedInUser } from '../dashboard/DashboardPage';
import { checkIn } from '../../services/attendanceService';

type Props = {
  user: LoggedInUser;
  onBack: () => void;
  /** Called after a successful check-in so the caller can refresh */
  onCheckedIn?: () => void;
};

export default function CheckInPage({ user, onBack, onCheckedIn }: Props) {
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [locationPermission, requestLocationPermission] =
    Location.useForegroundPermissions();

  const [facing] = useState<CameraType>('front');
  const [selfieUri, setSelfieUri] = useState<string | null>(null);

  const [locStatus, setLocStatus] = useState<'idle' | 'checking' | 'ok' | 'error'>('idle');
  const [locMessage, setLocMessage] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [city, setCity] = useState<string | undefined>(undefined);
  const [mocked, setMocked] = useState(false);
  const [servicesOn, setServicesOn] = useState<boolean | null>(null);

  // Security signals from the device (best-effort; the server doesn't fully trust them)
  const [vpnActive, setVpnActive] = useState(false);
  const [canMockLocation, setCanMockLocation] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  // On mount: request camera + location + check services + security signals
  useEffect(() => {
    (async () => {
      if (!cameraPermission?.granted) {
        await requestCameraPermission();
      }
      if (!locationPermission?.granted) {
        await requestLocationPermission();
      }
      const enabled = await Location.hasServicesEnabledAsync();
      setServicesOn(enabled);

      // VPN check — flag only, don't block
      try {
        const net = await NetInfo.fetch();
        const isVpn =
          net.type === 'vpn' || (net.details as any)?.isVpn === true;
        setVpnActive(isVpn);
      } catch {
        /* ignore */
      }

      // Android mock-location check via jail-monkey (independent from expo-location)
      try {
        setCanMockLocation(JailMonkey.canMockLocation());
      } catch {
        /* ignore — Expo Go or unsupported platform */
      }
    })();
  }, []);

  const promptEnableLocation = async () => {
    Alert.alert(
      'Location is off',
      'Please turn on location services so we can record your check-in location.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ]
    );
  };

  const captureLocation = useCallback(async () => {
    setLocStatus('checking');
    setLocMessage('Capturing your location...');

    const enabled = await Location.hasServicesEnabledAsync();
    setServicesOn(enabled);

    if (!enabled) {
      setLocStatus('error');
      setLocMessage('Location services are OFF. Turn it on to capture your location.');
      promptEnableLocation();
      return;
    }

    if (!locationPermission?.granted) {
      const res = await requestLocationPermission();
      if (!res.granted) {
        setLocStatus('error');
        setLocMessage('Location permission denied. Check-in will be sent without location.');
        return;
      }
    }

    try {
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setCoords({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
      setMocked((loc as any).mocked === true);
      setLocStatus('ok');
      setLocMessage('Location captured.');

      try {
        const places = await Location.reverseGeocodeAsync({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        });
        const p = places[0];
        setCity(
          [p?.city, p?.region].filter(Boolean).join(', ') ||
            p?.subregion ||
            undefined
        );
      } catch {
        /* ignore — city optional */
      }
      return;
    } catch {
      try {
        const last = await Location.getLastKnownPositionAsync({
          maxAge: 5 * 60 * 1000,
        });
        if (last) {
          setCoords({
            latitude: last.coords.latitude,
            longitude: last.coords.longitude,
          });
          setMocked((last as any).mocked === true);
          setLocStatus('ok');
          setLocMessage('Using last known location.');
          return;
        }
      } catch {}
    }

    setLocStatus('error');
    setLocMessage('Could not get location. You can still check in without it.');
  }, [locationPermission, requestLocationPermission]);

  const takeSelfie = async () => {
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) {
        Alert.alert(
          'Camera permission required',
          'We need camera access to take your selfie.'
        );
        return;
      }
    }
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.6 });
      if (photo?.uri) setSelfieUri(photo.uri);
    } catch (e: any) {
      Alert.alert('Camera error', e?.message ?? 'Could not take selfie');
    }
  };

  const handleCheckIn = async () => {
    if (!selfieUri) {
      Alert.alert('Selfie required', 'Please take a selfie first.');
      return;
    }

    setSubmitting(true);
    try {
      // Best effort: if location wasn't captured yet, try now.
      let lat = coords?.latitude ?? null;
      let lng = coords?.longitude ?? null;
      let useCity = city;

      if (lat == null || lng == null) {
        await captureLocation();
        if (!coords) {
          try {
            const loc = await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.High,
            });
            lat = loc.coords.latitude;
            lng = loc.coords.longitude;
            setMocked((loc as any).mocked === true);
          } catch {
            /* leave lat/lng null */
          }
        }
      }

      if (lat == null || lng == null) {
        Alert.alert(
          'Location required',
          'We could not get your location. Turn on location services and try again.'
        );
        return;
      }

      // Refresh the security signals right before submitting — VPN state
      // can change between screen mount and check-in.
      let vpnNow = vpnActive;
      let mockNow = canMockLocation;
      try {
        const net = await NetInfo.fetch();
        vpnNow = net.type === 'vpn' || (net.details as any)?.isVpn === true;
      } catch {
        /* keep previous value */
      }
      try {
        mockNow = JailMonkey.canMockLocation();
      } catch {
        /* keep previous value */
      }

      const res = await checkIn({
        selfieUri,
        latitude: lat,
        longitude: lng,
        city: useCity,
        mockedGps: mocked,
        vpnActive: vpnNow,
        canMockLocation: mockNow,
      });

      if (!res.ok) {
        const errMsg = res.error || 'Check-in failed';

        if (/check-in is closed/i.test(errMsg) || /grace period ended/i.test(errMsg)) {
          Alert.alert('Check-in closed', errMsg, [
            { text: 'OK', onPress: onBack },
          ]);
          return;
        }

        if (/already checked in/i.test(errMsg)) {
          Alert.alert('Already checked in', 'You have already checked in today.', [
            { text: 'OK', onPress: onBack },
          ]);
          return;
        }

        if (/device mismatch/i.test(errMsg)) {
          Alert.alert(
            'Device not allowed',
            'This phone is not the one registered for your account.'
          );
          return;
        }

        Alert.alert('Check-in failed', errMsg);
        return;
      }

      const rec: any = res.data;
      const statusLabel =
        rec?.status === 'present'
          ? 'Present'
          : rec?.status === 'late'
          ? 'Late'
          : rec?.status ?? 'Recorded';

      const time = rec?.clockIn
        ? new Date(rec.clockIn).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });

      const flags: string[] = Array.isArray(rec?.flags) ? rec.flags : [];
      const warnLine =
        flags.length > 0
          ? `\n\n⚠️ This check-in was flagged for review: ${flags.join(', ')}.`
          : '';

      Alert.alert(
        'Checked In',
        `You are checked in at ${time}.\nStatus: ${statusLabel}.${warnLine}`,
        [
          {
            text: 'OK',
            onPress: () => {
              onCheckedIn?.();
              onBack();
            },
          },
        ]
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- permission gates ----------
  if (!cameraPermission || !locationPermission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  if (!cameraPermission.granted) {
    return (
      <View style={styles.center}>
        <Ionicons name="camera-outline" size={48} color="#2563eb" />
        <Text style={styles.permTitle}>Camera permission needed</Text>
        <Text style={styles.permText}>
          We need camera access to take your selfie for check-in.
        </Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestCameraPermission}>
          <Text style={styles.permBtnText}>Allow Camera</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.backLink} onPress={onBack}>
          <Text style={styles.backLinkText}>Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!locationPermission.granted) {
    return (
      <View style={styles.center}>
        <Ionicons name="location-outline" size={48} color="#2563eb" />
        <Text style={styles.permTitle}>Location permission needed</Text>
        <Text style={styles.permText}>
          We use your location to record where you checked in. Check-in requires location.
        </Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestLocationPermission}>
          <Text style={styles.permBtnText}>Allow Location</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.backLink} onPress={onBack}>
          <Text style={styles.backLinkText}>Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (servicesOn === false) {
    return (
      <View style={styles.center}>
        <Ionicons name="location-outline" size={48} color="#d97706" />
        <Text style={styles.permTitle}>Location is OFF</Text>
        <Text style={styles.permText}>
          Turn on location services so we can record your check-in location.
        </Text>
        <TouchableOpacity
          style={styles.permBtn}
          onPress={() => Linking.openSettings()}
        >
          <Text style={styles.permBtnText}>Open Settings</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.backLink} onPress={onBack}>
          <Text style={styles.backLinkText}>Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const canSubmit = !!selfieUri && locStatus !== 'checking' && !submitting;
  const hasSecurityWarning = mocked || vpnActive || canMockLocation;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Ionicons name="chevron-back" size={22} color="#2563eb" />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.title}>Check In</Text>
      <Text style={styles.subtitle}>
        {user.name}
        {(user as any).employeeCode ? ` • ${(user as any).employeeCode}` : ''}
      </Text>

      {/* Security warning banner — visible to the employee before submitting */}
      {hasSecurityWarning && (
        <View style={styles.warnBanner}>
          <Ionicons name="shield-outline" size={18} color="#b45309" />
          <View style={{ flex: 1 }}>
            <Text style={styles.warnTitle}>Environment check</Text>
            <Text style={styles.warnBody}>
              {mocked
                ? '• Mock GPS detected\n'
                : ''}
              {canMockLocation
                ? '• Mock location is enabled on this device\n'
                : ''}
              {vpnActive
                ? '• VPN is active\n'
                : ''}
              This check-in will be flagged for review by your supervisor.
            </Text>
          </View>
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.stepHeader}>
          <View style={styles.stepBadge}>
            <Text style={styles.stepBadgeText}>1</Text>
          </View>
          <Text style={styles.stepTitle}>Take a selfie</Text>
          {selfieUri && (
            <Ionicons name="checkmark-circle" size={22} color="#059669" />
          )}
        </View>

        <View style={styles.cameraBox}>
          <CameraView ref={cameraRef} style={styles.camera} facing={facing} />
        </View>

        {selfieUri ? (
          <View style={styles.okBox}>
            <Ionicons name="checkmark-circle" size={18} color="#059669" />
            <Text style={styles.okText}>Selfie captured</Text>
            <TouchableOpacity
              style={styles.retakeBtn}
              onPress={() => setSelfieUri(null)}
            >
              <Text style={styles.retakeText}>Retake</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity style={styles.primaryBtn} onPress={takeSelfie}>
            <Ionicons name="camera-outline" size={18} color="#fff" />
            <Text style={styles.primaryBtnText}>Capture Selfie</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.stepHeader}>
          <View style={styles.stepBadge}>
            <Text style={styles.stepBadgeText}>2</Text>
          </View>
          <Text style={styles.stepTitle}>Capture location</Text>
          {locStatus === 'ok' && (
            <Ionicons name="checkmark-circle" size={22} color="#059669" />
          )}
        </View>

        <Text
          style={[
            styles.locMessage,
            locStatus === 'ok' && { color: '#059669' },
            locStatus === 'error' && { color: '#d97706' },
          ]}
        >
          {locMessage || 'Tap below to capture your current location.'}
        </Text>

        {coords && (
          <Text style={styles.coords}>
            Lat: {coords.latitude.toFixed(5)}, Lng: {coords.longitude.toFixed(5)}
            {mocked ? '  (mock GPS flagged)' : ''}
            {city ? `  • ${city}` : ''}
          </Text>
        )}

        <TouchableOpacity
          style={[
            styles.secondaryBtn,
            locStatus === 'checking' && { opacity: 0.6 },
          ]}
          onPress={captureLocation}
          disabled={locStatus === 'checking'}
        >
          {locStatus === 'checking' ? (
            <ActivityIndicator color="#2563eb" />
          ) : (
            <>
              <Ionicons name="location-outline" size={18} color="#2563eb" />
              <Text style={styles.secondaryBtnText}>
                {locStatus === 'ok'
                  ? 'Recapture Location'
                  : 'Capture Location'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[styles.submitBtn, !canSubmit && styles.submitBtnDisabled]}
        onPress={handleCheckIn}
        disabled={!canSubmit}
      >
        {submitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Ionicons name="log-in-outline" size={20} color="#fff" />
            <Text style={styles.submitBtnText}>Confirm Check In</Text>
          </>
        )}
      </TouchableOpacity>

      <Text style={styles.footnote}>
        Location is required for check-in and is used to verify where you punched in.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },
  content: { padding: 20, paddingBottom: 40 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  permTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1a1a2e',
    marginTop: 12,
  },
  permText: {
    fontSize: 14,
    color: '#374151',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 16,
    lineHeight: 20,
  },
  permBtn: {
    backgroundColor: '#2563eb',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 10,
  },
  permBtnText: { color: '#fff', fontWeight: '700' },
  backLink: { marginTop: 14 },
  backLinkText: { color: '#2563eb', fontWeight: '600' },

  topBar: { marginBottom: 10 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  backText: { fontSize: 14, fontWeight: '700', color: '#2563eb' },

  title: { fontSize: 24, fontWeight: '800', color: '#1a1a2e' },
  subtitle: { fontSize: 13, color: '#6b7280', marginTop: 2, marginBottom: 18 },

  // Security warning banner
  warnBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  warnTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#92400e',
    marginBottom: 3,
  },
  warnBody: {
    fontSize: 12,
    color: '#78350f',
    lineHeight: 17,
  },

  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  stepBadgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  stepTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1a1a2e',
    flex: 1,
  },

  cameraBox: {
    height: 240,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000',
    marginBottom: 12,
  },
  camera: { flex: 1 },

  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563eb',
    borderRadius: 10,
    paddingVertical: 12,
  },
  primaryBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  okBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ecfdf5',
    borderRadius: 10,
    padding: 10,
  },
  okText: { fontSize: 13, fontWeight: '700', color: '#059669', flex: 1 },
  retakeBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  retakeText: { fontSize: 12, fontWeight: '700', color: '#2563eb' },

  locMessage: { fontSize: 13, color: '#374151', marginBottom: 6 },
  coords: { fontSize: 11, color: '#9ca3af', marginBottom: 10 },

  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    paddingVertical: 12,
  },
  secondaryBtnText: { color: '#2563eb', fontSize: 14, fontWeight: '700' },

  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 16,
    marginTop: 8,
  },
  submitBtnDisabled: { opacity: 0.45 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  footnote: {
    fontSize: 11,
    color: '#9ca3af',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 16,
  },
});