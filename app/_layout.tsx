import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ErrorBoundary from '../src/components/ErrorBoundary';
import { AppProvider } from '../src/AppProviders';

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
