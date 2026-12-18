import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Image,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppHeader from '../../components/AppHeader';
import type { LoggedInUser, Employee } from '../dashboard/DashboardPage';
import {
  listEmployees,
  deactivateEmployee,
  reactivateEmployee,
} from '../../services/employeeService';
import { API_BASE } from '../../constants/config';

type Props = {
  user: LoggedInUser;
  onAdd: () => void;
  onEdit: (employee: Employee) => void;
  onLogout?: () => void;
};

const PAGE_SIZE = 10;

export default function EmployeesPage({
  user,
  onAdd,
  onEdit,
  onLogout,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const res = await listEmployees();
      if (!res.ok) throw new Error(res.error || 'Failed to load employees');
      setEmployees(res.data);
    } catch (e: any) {
      setError(e?.message || 'Failed to load employees');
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        (e.phone ?? '').toLowerCase().includes(q) ||
        (e.supervisorName ?? '').toLowerCase().includes(q) ||
        (e.employeeId ?? '').toLowerCase().includes(q)
    );
  }, [employees, search]);

  const visible = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const handleSearch = (text: string) => {
    setSearch(text);
    setVisibleCount(PAGE_SIZE);
  };

  const handleDeactivate = (emp: Employee) => {
    Alert.alert(
      'Deactivate',
      `Deactivate ${emp.name}? They will be marked inactive.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deactivate',
          style: 'destructive',
          onPress: async () => {
            const res = await deactivateEmployee(emp.id);
            if (!res.ok) {
              Alert.alert('Error', res.error || 'Failed to deactivate');
              return;
            }
            await loadAll();
          },
        },
      ]
    );
  };

  const handleReactivate = (emp: Employee) => {
    Alert.alert(
      'Reactivate',
      `Reactivate ${emp.name}? They will be able to check in again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reactivate',
          style: 'default',
          onPress: async () => {
            const res = await reactivateEmployee(emp.id);
            if (!res.ok) {
              Alert.alert('Error', res.error || 'Failed to reactivate');
              return;
            }
            await loadAll();
          },
        },
      ]
    );
  };

  // Full photo URL from backend (photoUrl is like "/uploads/profiles/...")
  const photoUrlFor = (emp: Employee): string | null => {
    const photo = (emp as any).photoUrl as string | undefined;
    if (!photo) return null;
    if (photo.startsWith('http')) return photo;
    const SERVER_BASE = API_BASE.replace(/\/api$/, '');
    return `${SERVER_BASE}${photo}`;
  };

  // ---------- loading / error states ----------
  if (loading) {
    return (
      <View style={styles.container}>
        <AppHeader name={user.name} role={user.role} onLogout={onLogout} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#2563eb" />
          <Text style={styles.loadingText}>Loading employees...</Text>
        </View>
      </View>
    );
  }

  if (error) {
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
        <View style={styles.titleRow}>
          <Text style={styles.title}>Employees ({employees.length})</Text>
          <TouchableOpacity style={styles.addBtn} onPress={onAdd}>
            <Ionicons name="add" size={16} color="#fff" />
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color="#9ca3af" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name, phone, supervisor, code"
            placeholderTextColor="#9ca3af"
            value={search}
            onChangeText={handleSearch}
            autoCapitalize="none"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => handleSearch('')}>
              <Ionicons name="close-circle" size={18} color="#9ca3af" />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        >
          {visible.length === 0 ? (
            <Text style={styles.emptyText}>No employees found.</Text>
          ) : (
            visible.map((emp) => {
              const photoUrl = photoUrlFor(emp);
              const inactive = emp.active === false;
              return (
                <View
                  key={emp.id}
                  style={[styles.row, inactive && { opacity: 0.6 }]}
                >
                  {photoUrl ? (
                    <Image source={{ uri: photoUrl }} style={styles.avatarImg} />
                  ) : (
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {emp.name
                          .split(' ')
                          .map((w) => w[0])
                          .slice(0, 2)
                          .join('')}
                      </Text>
                    </View>
                  )}

                  <View style={styles.rowBody}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Text style={styles.empName} numberOfLines={1}>
                        {emp.name}
                      </Text>
                      {inactive && (
                        <Text style={styles.inactiveBadge}>Inactive</Text>
                      )}
                    </View>
                    <Text style={styles.empMeta} numberOfLines={1}>
                      {emp.phone ?? '—'}
                    </Text>
                    <Text style={styles.empMeta} numberOfLines={1}>
                      Supervisor: {emp.supervisorName ?? 'Unassigned'}
                    </Text>
                  </View>

                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() => onEdit(emp)}
                    >
                      <Ionicons
                        name="create-outline"
                        size={18}
                        color="#2563eb"
                      />
                    </TouchableOpacity>

                    {inactive ? (
                      <TouchableOpacity
                        style={styles.iconBtn}
                        onPress={() => handleReactivate(emp)}
                      >
                        <Ionicons
                          name="play-circle-outline"
                          size={18}
                          color="#059669"
                        />
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={styles.iconBtn}
                        onPress={() => handleDeactivate(emp)}
                      >
                        <Ionicons
                          name="pause-circle-outline"
                          size={18}
                          color="#d97706"
                        />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })
          )}

          {hasMore && (
            <TouchableOpacity
              style={styles.loadMoreBtn}
              onPress={() => setVisibleCount((c) => c + PAGE_SIZE)}
              activeOpacity={0.8}
            >
              <Ionicons name="chevron-down" size={18} color="#2563eb" />
              <Text style={styles.loadMoreText}>
                Load More ({filtered.length - visibleCount} remaining)
              </Text>
            </TouchableOpacity>
          )}

          {!hasMore && filtered.length > PAGE_SIZE && (
            <Text style={styles.endText}>You've reached the end.</Text>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },
  contentWrap: { flex: 1, paddingHorizontal: 20, paddingTop: 16 },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: { fontSize: 22, fontWeight: '800', color: '#1a1a2e' },

  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  addBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#111827', padding: 0 },

  list: { flex: 1 },
  listContent: { paddingBottom: 24 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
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
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  avatarImg: { width: 40, height: 40, borderRadius: 20, marginRight: 10 },
  avatarText: { fontSize: 12, fontWeight: '800', color: '#2563eb' },

  rowBody: { flex: 1 },
  empName: { fontSize: 14, fontWeight: '700', color: '#1a1a2e' },
  empMeta: { fontSize: 11, color: '#9ca3af', marginTop: 1 },

  inactiveBadge: {
    fontSize: 9,
    fontWeight: '800',
    color: '#dc2626',
    backgroundColor: '#fef2f2',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    overflow: 'hidden',
  },

  actions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyText: {
    fontSize: 13,
    color: '#9ca3af',
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 20,
  },

  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 4,
    marginBottom: 8,
  },
  loadMoreText: { fontSize: 13, fontWeight: '700', color: '#2563eb' },

  endText: {
    fontSize: 12,
    color: '#9ca3af',
    textAlign: 'center',
    paddingVertical: 12,
    fontStyle: 'italic',
  },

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