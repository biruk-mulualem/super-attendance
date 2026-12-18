import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { UserRole } from '../pages/dashboard/DashboardPage';

type Props = {
  name: string;
  role: UserRole;
  onLogout?: () => void;
  onOpenSettings?: () => void; // optional — wire from the navigator if you have a Settings screen
};

export default function AppHeader({
  name,
  role,
  onLogout,
  onOpenSettings,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();

  const close = () => setMenuOpen(false);

  return (
    <>
      <View
        style={[
          styles.container,
          { paddingTop: insets.top + 12 },
        ]}
      >
        <Text style={styles.title}>Super Attendance</Text>

        <TouchableOpacity
          style={styles.profileBtn}
          onPress={() => setMenuOpen(true)}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="person-circle-outline" size={30} color="#fff" />
          <Ionicons
            name="caret-down"
            size={14}
            color="#fff"
            style={styles.chevron}
          />
        </TouchableOpacity>
      </View>

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={close}
      >
        <Pressable style={styles.backdrop} onPress={close}>
          <Pressable
            style={[
              styles.menu,
              { marginTop: insets.top + 12 + 52 },
            ]}
            onPress={() => {}}
          >
            <View style={styles.menuHeader}>
              <Text style={styles.menuName} numberOfLines={1}>
                {name}
              </Text>
              <Text style={styles.menuRole}>{role.toUpperCase()}</Text>
            </View>

            {onOpenSettings && (
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => {
                  close();
                  onOpenSettings();
                }}
              >
                <Ionicons
                  name="settings-outline"
                  size={18}
                  color="#374151"
                />
                <Text style={styles.menuItemText}>Settings</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => {
                close();
                onLogout?.();
              }}
            >
              <Ionicons name="log-out-outline" size={18} color="#ef4444" />
              <Text style={[styles.menuItemText, { color: '#ef4444' }]}>
                Logout
              </Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#2563eb',
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
    letterSpacing: 0.2,
  },
  profileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 2,
  },
  chevron: {
    marginLeft: -2,
    marginTop: 10,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.25)',
    alignItems: 'flex-end',
    paddingRight: 16,
  },
  menu: {
    width: 210,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  menuHeader: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    marginBottom: 4,
  },
  menuName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a1a2e',
  },
  menuRole: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6b7280',
    marginTop: 2,
    letterSpacing: 0.5,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  menuItemText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
});