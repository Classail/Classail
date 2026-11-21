import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '../lib/session';
import { colors } from '../theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        {/* style của expo-status-bar là chuỗi, không phải style của React Native. */}
        {/* eslint-disable-next-line react/style-prop-object */}
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerShadowVisible: false,
            headerTintColor: colors.ink,
            headerTitleStyle: { fontWeight: '600' },
            contentStyle: { backgroundColor: colors.bg },
            headerBackTitle: 'Quay lại',
          }}
        >
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="index" options={{ title: 'Lớp của tôi' }} />
          <Stack.Screen
            name="classes/[classId]"
            options={{ title: 'Bài kiểm tra giấy' }}
          />
        </Stack>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
