import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Pressable,
  Image,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import MapView, { Marker, type MapPressEvent } from 'react-native-maps';
import AppHeader from '../../components/AppHeader';
import type { LoggedInUser, Employee } from '../dashboard/DashboardPage';
import { listSupervisors } from '../../services/supervisorService';
import {
  updateEmployee,
  deleteEmployee,
  setEmployeeLocation,
  uploadEmployeePhoto,
} from '../../services/employeeService';
import { getSettings } from '../../services/settingService';
import { SERVER_BASE } from '../../constants/config';

type Props = {
  user: LoggedInUser;
  employee: Employee;
  onBack: () => void;
  onUpdated: () => void;
  onDeleted: () => void;
  onLogout?: () => void;
};

type PickedLocation = { latitude: number; longitude: number; city?: string };
type Supervisor = { id: string; name: string; salesRegion?: string };

function resolvePhotoUri(photo: string | null): string | null {
  if (!photo) return null;
  if (
    photo.startsWith('http://') ||
    photo.startsWith('https://') ||
    photo.startsWith('file://') ||
    photo.startsWith('content://') ||
    photo.startsWith('ph://') ||
    photo.startsWith('data:')
  ) {
    return photo;
  }
  return `${SERVER_BASE}${photo.startsWith('/') ? '' : '/'}${photo}`;
}

export default function EditEmployeePage({
  user,
  employee,
  onBack,
  onUpdated,
  onDeleted,
  onLogout,
}: Props) {
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [defaultRadiusM, setDefaultRadiusM] = useState<number | null>(null);

  const [name, setName] = useState(employee.name);
  const [phone, setPhone] = useState(employee.phone ?? '');
  const [photo, setPhoto] = useState<string | null>(
    (employee as any).photoUrl ?? null
  );
  const [supervisorId, setSupervisorId] = useState<string | undefined>(
    employee.supervisorId
  );
 const [supervisorName, setSupervisorName] = useState<string | undefined>(
  employee.supervisorName ?? undefined
);
  const [location, setLocation] = useState<PickedLocation | null>(() => {
    const lat = (employee as any).assignedLat;
    const lng = (employee as any).assignedLng;
    if (lat == null || lng == null) return null;
    return {
      latitude: Number(lat),
      longitude: Number(lng),
      city: (employee as any).assignedCity ?? undefined,
    };
  });
  const [assignOpen, setAssignOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [mapOpen, setMapOpen] = useState(false);
  const [pin, setPin] = useState<{ latitude: number; longitude: number } | null>(null);
  const [mapBusy, setMapBusy] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeSearching, setPlaceSearching] = useState(false);
  const mapRef = useRef<MapView>(null);

  useEffect(() => {
    (async () => {
      const [supRes, setRes] = await Promise.all([
        listSupervisors(),
        getSettings(),
      ]);
      if (supRes.ok) setSupervisors(supRes.data ?? []);
      if (setRes.ok) setDefaultRadiusM(setRes.data?.geofenceRadiusM ?? null);
    })();
  }, []);

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission denied', 'Photo library permission is required.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!res.canceled && res.assets[0]?.uri) setPhoto(res.assets[0].uri);
  };

  const capturePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission denied', 'Camera permission is required.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      quality: 0.6,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!res.canceled && res.assets[0]?.uri) setPhoto(res.assets[0].uri);
  };

  const openMapPicker = async () => {
    Keyboard.dismiss();
    if (location) {
      setPin({ latitude: location.latitude, longitude: location.longitude });
      setMapOpen(true);
      return;
    }
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Location permission needed', 'Allow location to center the map.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({});
      setPin({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
      setMapOpen(true);
    } catch (e: any) {
      Alert.alert('Location unavailable', e?.message ?? 'Could not get current location.');
    }
  };

  const onMapPress = (e: MapPressEvent) => setPin(e.nativeEvent.coordinate);

  const searchPlace = async () => {
    const q = placeQuery.trim();
    if (!q) return;
    Keyboard.dismiss();
    setPlaceSearching(true);
    try {
      const results = await Location.geocodeAsync(q);
      if (!results.length) {
        Alert.alert('No results', `No location found for "${q}".`);
        return;
      }
      const { latitude, longitude } = results[0];
      setPin({ latitude, longitude });
      mapRef.current?.animateToRegion(
        { latitude, longitude, latitudeDelta: 0.05, longitudeDelta: 0.05 },
        500
      );
    } catch (e: any) {
      Alert.alert('Search failed', e?.message ?? 'Could not search for this place.');
    } finally {
      setPlaceSearching(false);
    }
  };

  const savePin = async () => {
    if (!pin) return;
    setMapBusy(true);
    let city: string | undefined;
    try {
      const places = await Location.reverseGeocodeAsync({
        latitude: pin.latitude,
        longitude: pin.longitude,
      });
      city =
        [places[0]?.city, places[0]?.region].filter(Boolean).join(', ') ||
        undefined;
    } catch {}
    setLocation({ latitude: pin.latitude, longitude: pin.longitude, city });
    setMapBusy(false);
    setMapOpen(false);
    setPlaceQuery('');
  };

  const handleSave = async () => {
    Keyboard.dismiss();
    if (!name.trim() || !phone.trim()) {
      Alert.alert('Missing fields', 'Please fill in name and phone.');
      return;
    }

    setSaving(true);
    try {
      const supChanged =
        (supervisorId ?? null) !== (employee.supervisorId ?? null);

      const updated = await updateEmployee(employee.id, {
        name: name.trim(),
        phone: phone.trim(),
        supervisorId: supChanged ? supervisorId ?? null : undefined,
        assignedCity: location?.city,
        assignedLat: location?.latitude,
        assignedLng: location?.longitude,
      });

      if (!updated.ok) {
        Alert.alert('Save failed', updated.error ?? 'Unknown error');
        return;
      }

      if (location) {
        const locRes = await setEmployeeLocation(employee.id, {
          assignedCity: location.city,
          assignedLat: location.latitude,
          assignedLng: location.longitude,
          assignedRadiusM: defaultRadiusM ?? undefined,
        });
        if (!locRes.ok) console.warn('Location update failed:', locRes.error);
      }

      if (photo && !photo.startsWith('http') && !photo.startsWith('/uploads')) {
        const up = await uploadEmployeePhoto(employee.id, photo);
        if (!up.ok) console.warn('Photo upload failed:', up.error);
      }

      Alert.alert('Saved', `${name.trim()} updated.`, [
        { text: 'OK', onPress: onUpdated },
      ]);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    Keyboard.dismiss();
    Alert.alert(
      'Delete permanently',
      `Delete ${employee.name}? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const res = await deleteEmployee(employee.id);
            if (!res.ok) {
              Alert.alert('Delete failed', res.error ?? 'Unknown error');
              return;
            }
            onDeleted();
          },
        },
      ]
    );
  };

  const locationLabel = location
    ? location.city ??
      `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`
    : 'Pick on map';

  return (
    <View style={styles.container}>
      <AppHeader name={user.name} role={user.role} onLogout={onLogout} />

      <View style={styles.contentWrap}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack}>
            <Ionicons name="chevron-back" size={20} color="#2563eb" />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>

          <View style={styles.topActions}>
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
              <Text style={styles.saveBtnText}>{saving ? 'Saving' : 'Save'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete}>
              <Ionicons name="trash-outline" size={18} color="#ef4444" />
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.title}>Edit Employee</Text>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.scrollContent}
        >
          {/* Compact avatar row */}
          <View style={styles.avatarRow}>
            {photo ? (
              <Image
                source={{ uri: resolvePhotoUri(photo)! }}
                style={styles.avatar}
                onError={(e) =>
                  console.warn('Photo load failed:', e.nativeEvent?.error)
                }
              />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>
                  {name.split(' ').map((w) => w[0]).slice(0, 2).join('') || '?'}
                </Text>
              </View>
            )}
            <View style={styles.avatarActions}>
              <TouchableOpacity style={styles.chipBtn} onPress={pickPhoto}>
                <Ionicons name="image-outline" size={14} color="#2563eb" />
                <Text style={styles.chipBtnText}>Library</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.chipBtn} onPress={capturePhoto}>
                <Ionicons name="camera-outline" size={14} color="#2563eb" />
                <Text style={styles.chipBtnText}>Camera</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.label}>Full Name</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            returnKeyType="next"
          />

          <Text style={styles.label}>Phone Number</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            returnKeyType="done"
          />

          <Text style={styles.label}>Assigned Supervisor</Text>
          <TouchableOpacity
            style={styles.selectRow}
            onPress={() => {
              Keyboard.dismiss();
              setAssignOpen(true);
            }}
          >
            <Text style={styles.selectText}>{supervisorName ?? 'Unassigned'}</Text>
            <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
          </TouchableOpacity>

          <Text style={styles.label}>Assigned Location</Text>
          <TouchableOpacity style={styles.selectRow} onPress={openMapPicker}>
            <Text style={styles.selectText}>{locationLabel}</Text>
            <Ionicons name="map-outline" size={18} color="#2563eb" />
          </TouchableOpacity>
          {location && (
            <Text style={styles.coordsText}>
              GPS: {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
            </Text>
          )}
        </ScrollView>
      </View>

      {/* Supervisor modal */}
      <Modal
        visible={assignOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAssignOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setAssignOpen(false)}
        >
          <Pressable style={styles.modalCard}>
            <Text style={styles.modalTitle}>Assign to Supervisor</Text>
            <ScrollView
              style={{ maxHeight: 320 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {supervisors.length === 0 ? (
                <Text style={styles.emptyText}>No supervisors available.</Text>
              ) : (
                supervisors.map((sup) => (
                  <TouchableOpacity
                    key={sup.id}
                    style={styles.pickRow}
                    onPress={() => {
                      setSupervisorId(sup.id);
                      setSupervisorName(sup.name);
                      setAssignOpen(false);
                    }}
                  >
                    <View style={styles.pickAvatar}>
                      <Text style={styles.avatarText}>
                        {sup.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickName}>{sup.name}</Text>
                      {sup.salesRegion ? (
                        <Text style={styles.pickMeta}>{sup.salesRegion}</Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
            {supervisorId && (
              <TouchableOpacity
                style={styles.unassignBtn}
                onPress={() => {
                  setSupervisorId(undefined);
                  setSupervisorName(undefined);
                  setAssignOpen(false);
                }}
              >
                <Text style={styles.unassignText}>Unassign supervisor</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.modalCancel}
              onPress={() => setAssignOpen(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Map picker modal */}
      <Modal
        visible={mapOpen && !!pin}
        animationType="slide"
        onRequestClose={() => setMapOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={styles.mapHeader}>
            <TouchableOpacity onPress={() => setMapOpen(false)}>
              <Text style={styles.mapHeaderCancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.mapHeaderTitle}>Pick Location</Text>
            <TouchableOpacity onPress={savePin} disabled={mapBusy}>
              <Text style={styles.mapHeaderSave}>{mapBusy ? '...' : 'Save'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.mapSearchBar}>
            <Ionicons name="search-outline" size={16} color="#9ca3af" />
            <TextInput
              style={styles.mapSearchInput}
              placeholder="Search city or place..."
              placeholderTextColor="#9ca3af"
              value={placeQuery}
              onChangeText={setPlaceQuery}
              onSubmitEditing={searchPlace}
              returnKeyType="search"
              autoCapitalize="none"
            />
            {placeQuery.length > 0 && (
              <TouchableOpacity onPress={() => setPlaceQuery('')}>
                <Ionicons name="close-circle" size={16} color="#9ca3af" />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.mapSearchBtn}
              onPress={searchPlace}
              disabled={placeSearching}
            >
              {placeSearching ? (
                <ActivityIndicator size="small" color="#2563eb" />
              ) : (
                <Text style={styles.mapSearchBtnText}>Search</Text>
              )}
            </TouchableOpacity>
          </View>

          {pin && (
            <MapView
              ref={mapRef}
              style={{ flex: 1 }}
              initialRegion={{
                latitude: pin.latitude,
                longitude: pin.longitude,
                latitudeDelta: 0.05,
                longitudeDelta: 0.05,
              }}
              onPress={onMapPress}
            >
              <Marker coordinate={pin} />
            </MapView>
          )}

          <View style={styles.mapFooter}>
            <Ionicons name="location" size={16} color="#2563eb" />
            <Text style={styles.mapCoords}>
              {pin
                ? `${pin.latitude.toFixed(5)}, ${pin.longitude.toFixed(5)}`
                : 'Tap the map to choose a location'}
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },
  contentWrap: { flex: 1, paddingHorizontal: 20, paddingTop: 12 },
  scrollContent: { paddingBottom: 40 },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  backText: { fontSize: 14, fontWeight: '700', color: '#2563eb' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
  deleteBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  title: { fontSize: 20, fontWeight: '800', color: '#1a1a2e', marginBottom: 10 },

  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    marginBottom: 6,
  },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  avatarPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { fontSize: 18, fontWeight: '800', color: '#2563eb' },
  avatarActions: { flexDirection: 'row', gap: 8, marginLeft: 12, flex: 1 },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eff6ff',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  chipBtnText: { fontSize: 12, fontWeight: '700', color: '#2563eb' },

  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111827',
    backgroundColor: '#fff',
  },
  coordsText: { fontSize: 11, color: '#9ca3af', marginTop: 6 },

  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  selectText: { fontSize: 15, color: '#111827', fontWeight: '600' },

  emptyText: { fontSize: 13, color: '#9ca3af', textAlign: 'center', paddingVertical: 20 },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#1a1a2e', marginBottom: 12 },

  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  pickAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f3e8ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  pickName: { fontSize: 14, fontWeight: '700', color: '#1a1a2e' },
  pickMeta: { fontSize: 11, color: '#9ca3af', marginTop: 1 },
  avatarText: { fontSize: 12, fontWeight: '800', color: '#2563eb' },

  unassignBtn: {
    backgroundColor: '#fef2f2',
    borderRadius: 8,
    paddingVertical: 10,
    marginTop: 12,
    alignItems: 'center',
  },
  unassignText: { fontSize: 13, fontWeight: '700', color: '#dc2626' },

  modalCancel: {
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
    paddingVertical: 10,
    marginTop: 8,
    alignItems: 'center',
  },
  modalCancelText: { fontSize: 13, fontWeight: '700', color: '#374151' },

  mapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 12,
    backgroundColor: '#2563eb',
  },
  mapHeaderCancel: { color: '#fff', fontSize: 14, fontWeight: '700' },
  mapHeaderTitle: { color: '#fff', fontSize: 16, fontWeight: '800' },
  mapHeaderSave: { color: '#fff', fontSize: 14, fontWeight: '700' },

  mapSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginHorizontal: 12,
    marginTop: 10,
    marginBottom: 6,
  },
  mapSearchInput: { flex: 1, fontSize: 13, color: '#111827', padding: 0 },
  mapSearchBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 62,
    alignItems: 'center',
  },
  mapSearchBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  mapFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  mapCoords: { fontSize: 13, fontWeight: '600', color: '#374151' },
});