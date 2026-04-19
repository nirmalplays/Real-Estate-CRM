// app/(agent)/_layout.tsx
// Agent shell — left sidebar nav (Prop Desk–style rail), soft sage theme
//
// Note: Do not use expo-router <Link asChild><Pressable/></Link> here — Radix Slot
// merges props in a way that breaks react-native-web (CSSStyleDeclaration crash).

import { View, Text, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Slot, useSegments, useRouter, Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { stitchColors, stitchFonts } from '../../lib/stitchTheme';
import { cx } from '../../lib/cx';

type RouteKey = 'index' | 'upload' | 'match' | 'leads';

const SIDENAV: {
  route: RouteKey;
  href: Href;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
}[] = [
  { route: 'index', href: '/(agent)', label: 'Home', icon: 'home' },
  { route: 'upload', href: '/(agent)/upload', label: 'Listings', icon: 'upload' },
  { route: 'match', href: '/(agent)/match', label: 'Match', icon: 'domain' },
  { route: 'leads', href: '/(agent)/leads', label: 'Leads', icon: 'maps-ugc' },
];

function activeRouteFromSegments(segments: string[]): RouteKey {
  if (segments.includes('upload')) return 'upload';
  if (segments.includes('match')) return 'match';
  if (segments.includes('leads')) return 'leads';
  return 'index';
}

export default function AgentLayout() {
  const router = useRouter();
  const segments = useSegments();
  const active = activeRouteFromSegments(segments as string[]);
  const { width } = useWindowDimensions();
  const useBottomOnNarrow = width < 520;

  function go(href: Href) {
    router.push(href);
  }

  if (useBottomOnNarrow) {
    return (
      <View style={styles.shellMobile}>
        <View style={styles.mobileContent}>
          <Slot />
        </View>
        <SafeAreaView edges={['bottom']} style={styles.bottomBarSafe}>
          <View style={styles.bottomBar}>
            {SIDENAV.map(item => {
              const focused = active === item.route;
              return (
                <Pressable
                  key={item.route}
                  style={styles.bottomItem}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: focused }}
                  onPress={() => go(item.href)}
                >
                  <View
                    style={cx(
                      styles.bottomIconWrap,
                      focused && styles.bottomIconWrapActive,
                    )}
                  >
                    <MaterialIcons
                      name={item.icon}
                      size={22}
                      color={focused ? stitchColors.onPrimary : stitchColors.onSecondaryContainer}
                    />
                  </View>
                  <Text
                    style={cx(styles.bottomLabel, focused && styles.bottomLabelActive)}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={styles.shell}>
      <SafeAreaView edges={['top', 'left', 'bottom']} style={styles.sideSafe}>
        <View style={styles.sideRail}>
          <Text style={styles.brand}>Prop Desk</Text>
          <View style={styles.navItems}>
            {SIDENAV.map(item => {
              const focused = active === item.route;
              return (
                <Pressable
                  key={item.route}
                  style={cx(styles.navRow, focused && styles.navRowActive)}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected: focused }}
                  onPress={() => go(item.href)}
                >
                  <MaterialIcons
                    name={item.icon}
                    size={24}
                    color={focused ? stitchColors.primaryFixed : stitchColors.navRailMuted}
                  />
                  <Text
                    style={cx(styles.navLabel, focused && styles.navLabelActive)}
                    numberOfLines={2}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flex: 1 }} />
        </View>
      </SafeAreaView>
      <View style={styles.mainPane}>
        <Slot />
      </View>
    </View>
  );
}

const RAIL_W = 108;

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: stitchColors.surface,
  },
  shellMobile: {
    flex: 1,
    backgroundColor: stitchColors.surface,
  },
  mobileContent: {
    flex: 1,
  },
  sideSafe: {
    backgroundColor: stitchColors.navRail,
    alignSelf: 'stretch',
  },
  sideRail: {
    width: RAIL_W,
    flex: 1,
    backgroundColor: stitchColors.navRail,
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 12,
    alignItems: 'center',
  },
  brand: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 11,
    color: stitchColors.primaryFixed,
    letterSpacing: -0.2,
    marginBottom: 20,
    marginTop: 8,
    textAlign: 'center',
  },
  navItems: {
    gap: 6,
    width: '100%',
    alignItems: 'center',
  },
  navRow: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 12,
  },
  navRowActive: {
    backgroundColor: stitchColors.navRailActive,
  },
  navLabel: {
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 9,
    color: stitchColors.navRailMuted,
    marginTop: 4,
    textAlign: 'center',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  navLabelActive: {
    color: stitchColors.primaryFixed,
  },
  mainPane: {
    flex: 1,
    backgroundColor: stitchColors.surface,
    minWidth: 0,
  },
  bottomBarSafe: {
    backgroundColor: stitchColors.surfaceContainerLow,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: stitchColors.outlineVariant,
  },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 4,
    paddingHorizontal: 4,
  },
  bottomItem: {
    alignItems: 'center',
    minWidth: 64,
  },
  bottomIconWrap: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: 'transparent',
  },
  bottomIconWrapActive: {
    backgroundColor: stitchColors.primary,
  },
  bottomLabel: {
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 9,
    color: stitchColors.onSecondaryContainer,
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  bottomLabelActive: {
    color: stitchColors.primary,
  },
});
