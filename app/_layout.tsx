import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ErrorBoundary from '../src/components/ErrorBoundary';
import { AppProvider } from '../src/AppProviders';
import { installWebAlert } from '../src/webAlert';

// react-native-web's Alert is a no-op; the browser build needs real dialogs.
installWebAlert();

export default function Layout() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <AppProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false }} />
        </AppProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
