import React, { Suspense, type ComponentType } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { colors } from '../theme/tokens';

/**
 * Route-level code splitting for the mobile app.
 *
 * Metro evaluates every module reachable from `App.tsx` during cold start, so
 * a root navigator that statically imports all ~60 screens pays their module
 * evaluation (StyleSheet factories, constant tables, service imports) before
 * the first frame — on a low-end Android device that dominates startup.
 *
 * Screens are still declared exactly as before; they are simply registered as
 * lazy components, so a screen's module is only evaluated the first time the
 * user navigates to it. The navigator's own screen components stay mounted
 * across navigation, so this costs one dynamic import per screen per session
 * and nothing afterwards. A Suspense boundary renders the same neutral
 * spinner the app already uses while the chunk loads.
 *
 * Only secondary/destination screens are split: the tab roots, product,
 * search, cart, checkout, orders and auth screens stay eager so the primary
 * journeys never wait on a chunk.
 */
export function lazyNamed(
  loader: () => Promise<Record<string, unknown>>,
  exportName: string,
): ComponentType<Record<string, unknown>> {
  const Lazy = React.lazy(async () => {
    const module = await loader();
    const component = module[exportName] ?? module.default;
    if (typeof component !== 'function' && typeof component !== 'object') {
      throw new Error(`lazyNamed: ${exportName} is not a component`);
    }
    return { default: component as ComponentType<Record<string, unknown>> };
  });

  function LazyScreen(props: Record<string, unknown>) {
    return (
      <Suspense fallback={<LazyScreenFallback />}>
        <Lazy {...props} />
      </Suspense>
    );
  }
  LazyScreen.displayName = `Lazy(${exportName})`;
  return LazyScreen;
}

export function lazyScreen(
  loader: () => Promise<{ default: ComponentType<Record<string, unknown>> }>,
): ComponentType<Record<string, unknown>> {
  return lazyNamed(loader as () => Promise<Record<string, unknown>>, 'default');
}

function LazyScreenFallback() {
  return (
    <View style={styles.fallback} accessibilityRole="progressbar" accessibilityLabel="Loading screen">
      <ActivityIndicator size="large" color={colors.primary[600]} />
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
