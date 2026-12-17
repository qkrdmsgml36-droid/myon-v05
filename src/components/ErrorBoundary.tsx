import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C } from '../theme';

/**
 * Error boundary (design §4-4): a render error in one screen must not leave the
 * user with a white screen and no way back. Records stay on disk untouched.
 */
export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    if (__DEV__) console.warn('MYON render error', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <View style={styles.wrap}>
        <Text style={styles.title}>Something went wrong · 문제가 생겼어요</Text>
        <Text style={styles.body}>
          Your records are still saved on this device. Try opening this screen again.
          {'\n'}기록은 기기에 그대로 저장되어 있어요. 다시 열어 보세요.
          {'\n'}記録は端末にそのまま保存されています。もう一度開いてみてください。
          {'\n'}记录仍保存在此设备上，请再打开一次。
        </Text>
        <Pressable
          onPress={() => this.setState({ hasError: false })}
          style={styles.button}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Try again · 다시 시도 · 再試行 · 重试</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  title: { fontSize: 19, fontWeight: '800', color: C.ink, textAlign: 'center', marginBottom: 10 },
  body: { fontSize: 13, color: C.muted, textAlign: 'center', lineHeight: 21 },
  button: {
    marginTop: 18,
    backgroundColor: C.green,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 14,
  },
  buttonText: { color: C.white, fontWeight: '700' },
});
