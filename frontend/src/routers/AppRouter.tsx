import React, { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import LoginPage from '../pages/authentication/LoginPage';
import SignUpPage from '../pages/authentication/SignUpPage';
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
import LoadingScreen from '../components/LoadingScreen';

import { restoreSession, logout as apiLogout } from '../services/authService';
import { setUnauthorizedHandler } from '../services/interceptor';
import { getEmployee } from '../services/employeeService';

// Keep native splash (plain blue) up while JS boots
SplashScreen.preventAutoHideAsync().catch(() => {});

export type RootStackParamList = {
  Login: undefined;
  SignUp: undefined;
  Dashboard: undefined;
  AttendanceHistory:
    | { employeeId?: string; employeeName?: string }
    | undefined;
  CheckIn: undefined;
  AdminEmployees: undefined;
  AdminAddEmployee:
    | {
        prefillName?: string;
        prefillPhone?: string;
        prefillPhotoUrl?: string;
        signupRequestId?: string;
      }
    | undefined;
  AdminEditEmployee: { employeeId: string };
  AdminSupervisors: undefined;
  AdminAttendance: undefined;
  AdminSettings: undefined;
  AdminStatus: { status: 'Present' | 'Late' | 'Absent' | 'On Leave' };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function AppRouter() {
  const [user, setUser] = useState<LoggedInUser | null>(null);
  const [booted, setBooted] = useState(false);
  const [showLoader, setShowLoader] = useState(true);

  useEffect(() => {
    (async () => {
      const restored = await restoreSession();
      if (restored) setUser(restored);
      setBooted(true);
      // Hide native splash — LoadingScreen is already rendered underneath
      await SplashScreen.hideAsync().catch(() => {});
    })();
    setUnauthorizedHandler(() => setUser(null));
  }, []);

  const handleLogout = async () => {
    await apiLogout();
    setUser(null);
  };

  // While booting, render nothing — the native splash is on screen
  if (!booted) {
    return <View style={{ flex: 1, backgroundColor: '#208AEF' }} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#208AEF' }}>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {user ? (
            <>
              <Stack.Screen name="Dashboard">
                {(props) => (
                  <DashboardPage
                    {...props}
                    user={user}
                    onLogout={handleLogout}
                  />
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
                  <CheckInPage
                    user={user}
                    onBack={() => props.navigation.goBack()}
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="AdminEmployees">
                {(props) => (
                  <EmployeesPage
                    user={user}
                    onAdd={() =>
                      props.navigation.navigate('AdminAddEmployee')
                    }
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
                    prefillName={props.route.params?.prefillName}
                    prefillPhone={props.route.params?.prefillPhone}
                    prefillPhotoUrl={props.route.params?.prefillPhotoUrl}
                    signupRequestId={props.route.params?.signupRequestId}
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

              <Stack.Screen name="AdminStatus">
                {(props) => (
                  <StubScreen
                    title={`Status: ${props.route.params.status}`}
                    onBack={() => props.navigation.goBack()}
                  />
                )}
              </Stack.Screen>
            </>
          ) : (
            <>
              <Stack.Screen name="Login">
                {(props) => (
                  <LoginPage
                    {...props}
                    onLogin={(u) => setUser(u)}
                    onSignUp={() => props.navigation.navigate('SignUp')}
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="SignUp">
                {(props) => (
                  <SignUpPage onBack={() => props.navigation.goBack()} />
                )}
              </Stack.Screen>
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>

      {/* Loading screen overlay — sits on top until the 0→100 bar finishes */}
      {showLoader && (
        <LoadingScreen
          visible={booted}
          onDone={() => setShowLoader(false)}
        />
      )}
    </View>
  );
}

// ============================================================================
// Temporary stub for AdminStatus (the four status cards)
// Replace with a real StatusDetailPage when you build it.
// ============================================================================
function StubScreen({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#f4f6f8',
        padding: 24,
      }}
    >
      <Text style={{ fontSize: 20, fontWeight: '800', color: '#1a1a2e' }}>
        {title}
      </Text>
      <Text style={{ fontSize: 13, color: '#6b7280', marginTop: 8 }}>
        Coming soon
      </Text>
      <Text
        onPress={onBack}
        style={{ color: '#2563eb', fontWeight: '700', marginTop: 20 }}
      >
        Back
      </Text>
    </View>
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
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 24,
        }}
      >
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