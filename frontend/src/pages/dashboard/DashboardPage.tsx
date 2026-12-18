import React from 'react';
import { View, StyleSheet } from 'react-native';

import AdminDashboard from './components/AdminDashboard';
import SupervisorDashboard from './components/SupervisorDashboard';
import EmployeeDashboard from './components/EmployeeDashboard';
import AppHeader from '../../components/AppHeader';

export type UserRole = 'admin' | 'supervisor' | 'employee';

export type AttendanceRecord = {
  date: string;
  clockIn: string | null;
  clockOut: string | null;
  hours: string;
  status: 'Present' | 'Late' | 'Absent' | 'On Leave';
};

export type LoggedInUser = {
  id: string;
  name: string;
  role: UserRole;
  phone?: string;
  department?: string;
  salesRegion?: string;
  currentLocation?: string;

  // shift fields from Setting (authController.publicUser)
  shift?: string;                 // legacy free-form; prefer shiftStart/shiftEnd
  shiftStart?: string | null;
  shiftEnd?: string | null;
  graceMinutes?: number | null;
  autoCheckout?: boolean;

  // supervisor resolution
  supervisorId?: string;
  supervisorName?: string | null;

  // employee code (was employeeId — keep both for compatibility)
  employeeId?: string;
  employeeCode?: string;

  // assigned location
  assignedCity?: string;
  assignedLat?: number;
  assignedLng?: number;
  assignedRadiusM?: number;

  // misc
  photoUrl?: string;
  active?: boolean;
};

export type Employee = LoggedInUser & { role: 'employee' };
export type Supervisor = LoggedInUser & { role: 'supervisor' };

type Props = {
  user: LoggedInUser;
  onLogout: () => void;
  navigation?: any;
};

export default function DashboardPage({ user, onLogout, navigation }: Props) {
  return (
    <View style={styles.container}>
      <AppHeader name={user.name} role={user.role} onLogout={onLogout} />

      <View style={styles.body}>
        {user.role === 'admin' && (
          <AdminDashboard
            user={user}
            onOpenAdminPage={(page) => {
              if (page === 'employees') navigation?.navigate('AdminEmployees');
              if (page === 'supervisors') navigation?.navigate('AdminSupervisors');
              if (page === 'attendance') navigation?.navigate('AdminAttendance');
              if (page === 'settings') navigation?.navigate('AdminSettings');
            }}
          />
        )}

        {user.role === 'supervisor' && (
          <SupervisorDashboard
            user={user}
            onOpenEmployeeHistory={(employeeId, employeeName) =>
              navigation?.navigate('AttendanceHistory', {
                employeeId,
                employeeName,
              })
            }
          />
        )}

        {user.role === 'employee' && (
          <EmployeeDashboard
            user={user}
            onOpenHistory={() => navigation?.navigate('AttendanceHistory')}
            onOpenCheckIn={() => navigation?.navigate('CheckIn')}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6f8' },
  body: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },
});