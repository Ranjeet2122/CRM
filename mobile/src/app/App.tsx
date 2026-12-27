import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useEffect } from 'react';
import { AppState, StatusBar, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from 'react-redux';
import { C, Loading } from '../components/ui';
import { loadSession } from '../features/sessionSlice';
import { syncAndLoad } from '../features/sync';
import { ConsentScreen } from '../screens/ConsentScreen';
import { LeadFormScreen } from '../screens/LeadFormScreen';
import { LeadScreen } from '../screens/LeadScreen';
import { LeadsScreen } from '../screens/LeadsScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { OutcomeScreen } from '../screens/OutcomeScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { TodayScreen } from '../screens/TodayScreen';
import type { RootStack } from './navigation';
import { store, useAppDispatch, useAppSelector } from './store';

const Stack = createNativeStackNavigator<RootStack>();
const Tab = createBottomTabNavigator();
const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: C.brand, text: C.ink, border: C.line, background: C.paper, card: C.white } };
const icon = (glyph: string) => ({ color }: { color: string }) => <Text style={{ color, fontSize: 20 }}>{glyph}</Text>;

function Tabs() {
  const dispatch = useAppDispatch();
  useEffect(() => {
    dispatch(syncAndLoad());
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') dispatch(syncAndLoad()); });
    return () => sub.remove();
  }, [dispatch]);
  return (
    <Tab.Navigator screenOptions={{ tabBarLabelStyle: { fontSize: 12, fontWeight: '600' } }}>
      <Tab.Screen name="Today" component={TodayScreen} options={{ tabBarIcon: icon('◉') }} />
      <Tab.Screen name="Leads" component={LeadsScreen} options={{ tabBarIcon: icon('☰') }} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ tabBarIcon: icon('⚙') }} />
    </Tab.Navigator>
  );
}

function Root() {
  const dispatch = useAppDispatch();
  const { phase, tracker } = useAppSelector((s) => s.session);
  useEffect(() => { dispatch(loadSession()); }, [dispatch]);
  if (phase === 'loading') return <Loading />;
  if (phase === 'signedOut') return <LoginScreen />;
  if (!tracker?.connected) return <ConsentScreen />;
  return (
    <NavigationContainer theme={theme}>
      <Stack.Navigator>
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
        <Stack.Screen name="Lead" component={LeadScreen} options={{ title: 'Lead' }} />
        <Stack.Screen name="LeadForm" component={LeadFormScreen} options={({ route }) => ({ title: route.params.id ? 'Edit lead' : 'Add lead' })} />
        <Stack.Screen name="Outcome" component={OutcomeScreen} options={{ title: 'Update' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return <Provider store={store}><SafeAreaProvider><StatusBar barStyle="dark-content" /><Root /></SafeAreaProvider></Provider>;
}
