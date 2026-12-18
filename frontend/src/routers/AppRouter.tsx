import React, { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import LoginPage from '../pages/authentication/LoginPage';
import DashboardPage, {
  LoggedInUser,
  Employee,
} from '../pages/dashboard/DashboardPage';
import AttendanceHistoryPage from '../pages/employeeAttendanceHistory/AttendanceHistoryPage';
import CheckInPage from '../pages/checkIn/CheckInPage';
import EmployeesPage from '../pages/adminPage/EmployeesPage';
import AddEmployeePage from '../pages/adminPage/AddEmployeePage';
import EditEmployeePage from '../pages/adminPage/EditEmployeePage';
import SupervisorsPage from '../pages/adminPage/SupervisorsPage';
import AttendanceRecordsPage from '../pages/adminPage/AttendanceRecordsPage';
import SettingsPage from '../pages/adminPage/SettingsPage';

import { restoreSession, logout as apiLogout } from '../services/authService';
import { setUnauthorizedHandler } from '../services/interceptor';
import { getEmployee } from '../services/employeeService';

export type RootStackParamList = {
  Login: undefined;
  Dashboard: undefined;
  AttendanceHistory:
    | { employeeId?: string; employeeName?: string }
    | undefined;
  CheckIn: undefined;
  AdminEmployees: undefined;
  AdminAddEmployee: undefined;
  AdminEditEmployee: { employeeId: string };
  AdminSupervisors: undefined;
  AdminAttendance: undefined;
  AdminSettings: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function AppRouter() {
  const [user, setUser] = useState<LoggedInUser | null>(null);
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    (async () => {
      const restored = await restoreSession();
      if (restored) setUser(restored);
      setBooted(true);
    })();
    setUnauthorizedHandler(() => setUser(null));
  }, []);

  if (!booted) return null;

  const handleLogout = async () => {
    await apiLogout();
    setUser(null);
  };

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user ? (
          <>
            <Stack.Screen name="Dashboard">
              {(props) => (
                <DashboardPage {...props} user={user} onLogout={handleLogout} />
              )}
            </Stack.Screen>

            <Stack.Screen name="AttendanceHistory">
              {(props) => (
                <AttendanceHistoryPage
                  user={user}
                  employeeId={props.route.params?.employeeId}
                  employeeName={props.route.params?.employeeName}
                  onBack={() => props.navigation.goBack()}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="CheckIn">
              {(props) => (
                <CheckInPage user={user} onBack={() => props.navigation.goBack()} />
              )}
            </Stack.Screen>

            <Stack.Screen name="AdminEmployees">
              {(props) => (
                <EmployeesPage
                  user={user}
                  onAdd={() => props.navigation.navigate('AdminAddEmployee')}
                  onEdit={(emp: Employee) =>
                    props.navigation.navigate('AdminEditEmployee', {
                      employeeId: emp.id,
                    })
                  }
                  onLogout={handleLogout}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="AdminAddEmployee">
              {(props) => (
                <AddEmployeePage
                  user={user}
                  onBack={() => props.navigation.goBack()}
                  onCreated={() => props.navigation.goBack()}
                  onLogout={handleLogout}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="AdminEditEmployee">
              {(props) => (
                <EditEmployeeLoader
                  user={user}
                  employeeId={props.route.params.employeeId}
                  onBack={() => props.navigation.goBack()}
                  onUpdated={() => props.navigation.goBack()}
                  onDeleted={() => props.navigation.goBack()}
                  onLogout={handleLogout}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="AdminSupervisors">
              {(props) => (
                <SupervisorsPage user={user} onLogout={handleLogout} />
              )}
            </Stack.Screen>

            <Stack.Screen name="AdminAttendance">
              {(props) => (
                <AttendanceRecordsPage
                  user={user}
                  onLogout={handleLogout}
                  onOpenEmployeeHistory={(employeeId, employeeName) =>
                    props.navigation.navigate('AttendanceHistory', {
                      employeeId,
                      employeeName,
                    })
                  }
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="AdminSettings">
              {(props) => (
                <SettingsPage user={user} onLogout={handleLogout} />
              )}
            </Stack.Screen>
          </>
        ) : (
          <Stack.Screen name="Login">
            {(props) => <LoginPage {...props} onLogin={(u) => setUser(u)} />}
          </Stack.Screen>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

// ============================================================================
// Loader for AdminEditEmployee — fetches the employee from the API
// ============================================================================
function EditEmployeeLoader({
  user,
  employeeId,
  onBack,
  onUpdated,
  onDeleted,
  onLogout,
}: {
  user: LoggedInUser;
  employeeId: string;
  onBack: () => void;
  onUpdated: () => void;
  onDeleted: () => void;
  onLogout: () => void;
}) {
  const [emp, setEmp] = useState<Employee | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const res = await getEmployee(employeeId);
      if (res.ok) setEmp(res.data);
      else setErr(res.error || 'Failed to load employee');
    })();
  }, [employeeId]);

  if (err) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ color: '#dc2626' }}>{err}</Text>
      </View>
    );
  }
  if (!emp) return null;

  return (
    <EditEmployeePage
      user={user}
      employee={emp}
      onBack={onBack}
      onUpdated={onUpdated}
      onDeleted={onDeleted}
      onLogout={onLogout}
    />
  );
}