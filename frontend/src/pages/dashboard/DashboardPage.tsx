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

// Must match AdminPageKey in AdminDashboard.tsx
export type AdminPageKey =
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
            onOpenAdminPage={(page: AdminPageKey) => {
              switch (page) {
                case 'employees':
                  navigation?.navigate('AdminEmployees');
                  break;
                case 'supervisors':
                  navigation?.navigate('AdminSupervisors');
                  break;
                case 'attendance':
                  navigation?.navigate('AdminAttendance');
                  break;
                case 'settings':
                  navigation?.navigate('AdminSettings');
                  break;
                case 'status-present':
                  navigation?.navigate('AdminStatus', { status: 'Present' });
                  break;
                case 'status-late':
                  navigation?.navigate('AdminStatus', { status: 'Late' });
                  break;
                case 'status-absent':
                  navigation?.navigate('AdminStatus', { status: 'Absent' });
                  break;
                case 'status-leave':
                  navigation?.navigate('AdminStatus', { status: 'On Leave' });
                  break;
              }
            }}
            onApproveSignup={(req) =>
              navigation?.navigate('AdminAddEmployee', {
                prefillName: req.name,
                prefillPhone: req.phone,
                prefillPhotoUrl: req.photoUrl ?? undefined,
                signupRequestId: req.id,
              })
            }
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