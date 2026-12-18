import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppHeader from '../../components/AppHeader';
import type { LoggedInUser } from '../dashboard/DashboardPage';
import { listSupervisors } from '../../services/supervisorService';
import { listEmployees } from '../../services/employeeService';

type Props = {
  user: LoggedInUser;
  onLogout?: () => void;
};

type TeamMember = {
  id: string;
  name: string;
  phone?: string;
  employeeCode?: string | null;
  assignedCity?: string | null;
  photoUrl?: string | null;
  active?: boolean;
};

type Supervisor = {
  id: string;
  name: string;
  phone?: string;
  salesRegion?: string | null;
  department?: string | null;
  team: TeamMember[];
  teamCount: number;
};

const TEAM_PREVIEW_COUNT = 5;

export default function SupervisorsPage({ user, onLogout }: Props) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [employeeCount, setEmployeeCount] = useState(0);

  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    try {
      setError(null);
      const [supRes, empRes] = await Promise.all([
        listSupervisors(),
        listEmployees(),
      ]);

      if (!supRes.ok) {
        throw new Error(supRes.error || 'Failed to load supervisors');
      }

      setSupervisors(supRes.data ?? []);
      setEmployeeCount(empRes.ok ? (empRes.data ?? []).length : 0);
    } catch (e: any) {
      setError(e?.message || 'Failed to load supervisors');
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const filteredSupervisors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return supervisors;
    return supervisors.filter((sup) => {
      if (sup.name.toLowerCase().includes(q)) return true;
      if ((sup.salesRegion ?? '').toLowerCase().includes(q)) return true;
      return sup.team.some(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          (e.employeeCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [supervisors, search]);

  const totalRegions = useMemo(
    () =>
      new Set(supervisors.map((s) => s.salesRegion).filter(Boolean)).size,
    [supervisors]
  );

  const toggleExpand = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  const toggleShowAll = (id: string) =>
    setShowAll((prev) => ({ ...prev, [id]: !prev[id] }));

  // ---------- loading ----------
  if (loading) {
    return (
      <View style={styles.container}>
        <AppHeader name={user.name} role={user.role} onLogout={onLogout} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#2563eb" />
          <Text style={styles.loadingText}>Loading supervisors...</Text>
        </View>
      </View>
    );
  }

  // ---------- error ----------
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
        <Text style={styles.title}>Supervisors</Text>

        <View style={styles.statsLine}>
          <StatPill value={supervisors.length} label="Supervisors" color="#7c3aed" />
          <StatPill value={employeeCount} label="Employees" color="#2563eb" />
          <StatPill value={totalRegions} label="Regions" color="#0891b2" />
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color="#9ca3af" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search supervisor or employee"
            placeholderTextColor="#9ca3af"
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color="#9ca3af" />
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
          {filteredSupervisors.length === 0 ? (
            <Text style={styles.emptyText}>No supervisors found.</Text>
          ) : (
            filteredSupervisors.map((sup) => {
              const team = sup.team ?? [];
              const isOpen = !!expanded[sup.id];
              const isShowAll = !!showAll[sup.id];
              const visibleTeam = isShowAll
                ? team
                : team.slice(0, TEAM_PREVIEW_COUNT);
              const moreCount = team.length - TEAM_PREVIEW_COUNT;

              return (
                <View key={sup.id} style={styles.supCard}>
                  {/* Supervisor header */}
                  <TouchableOpacity
                    style={styles.supHeader}
                    activeOpacity={0.7}
                    onPress={() => toggleExpand(sup.id)}
                  >
                    <View style={styles.supAvatar}>
                      <Text style={styles.supAvatarText}>
                        {sup.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
                      </Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.supName}>{sup.name}</Text>
                      {sup.salesRegion ? (
                        <Text style={styles.supMeta}>{sup.salesRegion}</Text>
                      ) : null}
                    </View>

                    <View style={styles.teamBadge}>
                      <Text style={styles.teamBadgeText}>{team.length}</Text>
                    </View>

                    <Ionicons
                      name={isOpen ? 'chevron-up' : 'chevron-down'}
                      size={20}
                      color="#9ca3af"
                      style={{ marginLeft: 6 }}
                    />
                  </TouchableOpacity>

                  {/* Team list */}
                  {isOpen && (
                    <View style={styles.teamList}>
                      {team.length === 0 ? (
                        <Text style={styles.noTeam}>No employees assigned.</Text>
                      ) : (
                        <>
                          {visibleTeam.map((emp) => (
                            <View key={emp.id} style={styles.empRow}>
                              <View style={styles.empAvatar}>
                                <Text style={styles.empAvatarText}>
                                  {emp.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
                                </Text>
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.empName} numberOfLines={1}>
                                  {emp.name}
                                </Text>
                                <Text style={styles.empMeta} numberOfLines={1}>
                                  {emp.employeeCode ?? '—'}
                                  {emp.assignedCity ? ` • ${emp.assignedCity}` : ''}
                                </Text>
                              </View>
                            </View>
                          ))}

                          {moreCount > 0 && !isShowAll && (
                            <TouchableOpacity
                              style={styles.showAllBtn}
                              onPress={() => toggleShowAll(sup.id)}
                            >
                              <Text style={styles.showAllText}>
                                Show all ({team.length} total)
                              </Text>
                            </TouchableOpacity>
                          )}

                          {isShowAll && moreCount > 0 && (
                            <TouchableOpacity
                              style={styles.showAllBtn}
                              onPress={() => toggleShowAll(sup.id)}
                            >
                              <Text style={styles.showAllText}>Show less</Text>
                            </TouchableOpacity>
                          )}
                        </>
                      )}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      </View>
    </View>
  );
}

function StatPill({
  value,
  label,
  color,
}: {
  value: number;
  label: string;
  color: string;
}) {
  return (
    <View style={styles.statPill}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },
  contentWrap: { flex: 1, paddingHorizontal: 20, paddingTop: 16 },

  title: { fontSize: 22, fontWeight: '800', color: '#1a1a2e', marginBottom: 8 },

  statsLine: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  statPill: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 10, fontWeight: '600', color: '#6b7280', marginTop: 2 },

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

  emptyText: {
    fontSize: 13,
    color: '#9ca3af',
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 20,
  },

  supCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 10,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  supHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  supAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f3e8ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  supAvatarText: { fontSize: 12, fontWeight: '800', color: '#7c3aed' },
  supName: { fontSize: 14, fontWeight: '700', color: '#1a1a2e' },
  supMeta: { fontSize: 11, color: '#6b7280', marginTop: 1 },
  teamBadge: {
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teamBadgeText: { fontSize: 11, fontWeight: '800', color: '#2563eb' },

  teamList: {
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  empRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f9fafb',
  },
  empAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  empAvatarText: { fontSize: 9, fontWeight: '800', color: '#2563eb' },
  empName: { fontSize: 13, fontWeight: '600', color: '#1a1a2e' },
  empMeta: { fontSize: 10, color: '#9ca3af', marginTop: 1 },

  noTeam: {
    fontSize: 12,
    color: '#9ca3af',
    fontStyle: 'italic',
    paddingVertical: 10,
    textAlign: 'center',
  },

  showAllBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    marginTop: 4,
    backgroundColor: '#eff6ff',
    borderRadius: 8,
  },
  showAllText: { fontSize: 12, fontWeight: '700', color: '#2563eb' },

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