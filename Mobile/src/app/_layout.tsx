import { focusManager, hashKey, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import { getBranchScope } from '@/lib/branchScope';
import { SessionProvider, useSession } from '@/lib/session';
import { getActiveTeam } from '@/lib/team';
import { useAppColorScheme } from '@/lib/useColors';
import { ToastProvider } from '@/ui/feedback';

// Keep the splash up until we know whether a saved session is still valid — no sign-in flash.
SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      queryKeyHashFn: (key) => hashKey([getActiveTeam(), getBranchScope()?.id, ...key]),
    },
  },
});

export default function RootLayout(): JSX.Element {
  const scheme = useAppColorScheme();
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => subscription.remove();
  }, []);
  const c = scheme === 'dark' ? Colors.dark : Colors.light;
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, primary: c.brand, background: c.background, card: c.surface, text: c.text, border: c.border },
  };

  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <ThemeProvider value={theme}>
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          <ToastProvider>
            <RootNavigator />
          </ToastProvider>
        </ThemeProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}

function RootNavigator(): JSX.Element {
  const { state } = useSession();

  useEffect(() => {
    if (state.status !== 'loading') SplashScreen.hide();
    // Nothing of one account's data may outlive its session on a shared phone.
    if (state.status === 'signedOut') queryClient.clear();
  }, [state.status]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={state.status === 'signedIn'}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={state.status === 'signedOut'}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}
