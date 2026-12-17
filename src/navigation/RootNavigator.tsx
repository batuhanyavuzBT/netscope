import { Ionicons } from '@expo/vector-icons';
import { type BottomTabScreenProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '../components/ui';
import { DiscoverScreen } from '../screens/DiscoverScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { LookupScreen } from '../screens/LookupScreen';
import { PortScanScreen } from '../screens/PortScanScreen';
import { SummaryScreen } from '../screens/SummaryScreen';
import { colors, fonts } from '../theme/tokens';

export type RootTabParamList = {
  Summary: undefined;
  Discover: undefined;
  Ports: { host?: string } | undefined;
  Lookup: undefined;
  History: undefined;
};

export type TabScreenProps<Name extends keyof RootTabParamList> = BottomTabScreenProps<RootTabParamList, Name>;

const Tab = createBottomTabNavigator<RootTabParamList>();

const TAB_ICONS: Record<keyof RootTabParamList, IconName> = {
  Summary: 'shield-checkmark-outline',
  Discover: 'wifi',
  Ports: 'scan',
  Lookup: 'globe-outline',
  History: 'time-outline',
};

const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.background,
    border: colors.border,
    primary: colors.accent,
    text: colors.text,
  },
};

export function RootNavigator() {
  const insets = useSafeAreaInsets();
  return (
    <NavigationContainer theme={navigationTheme}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textFaint,
          tabBarStyle: [styles.tabBar, { height: 70 + insets.bottom, paddingBottom: insets.bottom + 8 }],
          tabBarLabelStyle: styles.tabLabel,
          // Etkin sekme, simgenin üstündeki yeşil çentikle işaretlenir.
          tabBarIcon: ({ color, focused }) => (
            <View style={styles.tabIcon}>
              <View style={[styles.tabMarker, focused && styles.tabMarkerActive]} />
              <Ionicons name={TAB_ICONS[route.name]} size={20} color={color} />
            </View>
          ),
        })}
      >
        <Tab.Screen name="Summary" component={SummaryScreen} options={{ title: 'Özet' }} />
        <Tab.Screen name="Discover" component={DiscoverScreen} options={{ title: 'Keşif' }} />
        <Tab.Screen name="Ports" component={PortScanScreen} options={{ title: 'Portlar' }} />
        <Tab.Screen name="Lookup" component={LookupScreen} options={{ title: 'Sorgu' }} />
        <Tab.Screen name="History" component={HistoryScreen} options={{ title: 'Geçmiş' }} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    elevation: 0,
  },
  tabLabel: { fontFamily: fonts.monoStrong, fontSize: 9, letterSpacing: 0.8, textTransform: 'uppercase' },
  tabIcon: { alignItems: 'center' },
  tabMarker: { position: 'absolute', top: -9, width: 22, height: 3, backgroundColor: 'transparent' },
  tabMarkerActive: { backgroundColor: colors.signal },
});
