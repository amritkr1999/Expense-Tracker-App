import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import {
  Home,
  ReceiptText,
  CalendarCheck,
  TrendingUp,
  PieChart,
  Plus,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeProvider';

export default function TabsLayout() {
  const { palette } = useTheme();
  const router = useRouter();

  return (
    <View style={{ flex: 1, backgroundColor: palette.bgCanvas }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: palette.bgCard,
            borderTopColor: palette.border,
            borderTopWidth: 1,
            height: 64,
            paddingBottom: 8,
            paddingTop: 6,
          },
          tabBarActiveTintColor: palette.cobalt,
          tabBarInactiveTintColor: palette.textMuted,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '600',
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
          }}
        />
        <Tabs.Screen
          name="transactions"
          options={{
            title: 'Orders',
            tabBarIcon: ({ color, size }) => (
              <ReceiptText color={color} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="commitments"
          options={{
            title: 'Bills & IOUs',
            tabBarIcon: ({ color, size }) => (
              <CalendarCheck color={color} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="investments"
          options={{
            title: 'Portfolio',
            tabBarIcon: ({ color, size }) => (
              <TrendingUp color={color} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="summary"
          options={{
            title: 'Summary',
            tabBarIcon: ({ color, size }) => (
              <PieChart color={color} size={size} />
            ),
          }}
        />
      </Tabs>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Quick Add Transaction"
        onPress={() => router.push('/modals/add-transaction')}
        style={[
          styles.fab,
          {
            backgroundColor: palette.cobalt,
            shadowColor: palette.cobalt,
          },
        ]}
      >
        <Plus color="#FFFFFF" size={26} strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 78,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
});
