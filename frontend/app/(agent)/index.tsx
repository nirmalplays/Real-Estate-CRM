// app/(agent)/index.tsx
// Agent home — UI aligned with Stitch CRM / Architectural Curator

import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase, getCurrentAgent } from '../../lib/supabase';
import {
  stitchColors,
  stitchFonts,
  stitchRadii,
  stitchShadowAmbient,
} from '../../lib/stitchTheme';
import { cx } from '../../lib/cx';

export default function AgentHome() {
  const router = useRouter();
  const [agent, setAgent] = useState<any>(null);
  const [stats, setStats] = useState({ properties: 0, leads: 0, deals: 0 });
  const [recentProperties, setRecentProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    const agentData = await getCurrentAgent();
    setAgent(agentData);

    if (!agentData) {
      setLoading(false);
      return;
    }

    const [propRes, leadRes] = await Promise.all([
      supabase
        .from('properties')
        .select('id', { count: 'exact' })
        .eq('agency_id', agentData.agency_id),
      supabase
        .from('leads')
        .select('id', { count: 'exact' })
        .eq('assigned_to', agentData.id),
    ]);

    setStats({
      properties: propRes.count ?? 0,
      leads: leadRes.count ?? 0,
      deals: 0,
    });

    const { data: props } = await supabase
      .from('properties')
      .select('id, title, locality, price, status, property_type, created_at')
      .eq('agency_id', agentData.agency_id)
      .order('created_at', { ascending: false })
      .limit(5);

    setRecentProperties(props ?? []);
    setLoading(false);
  }

  function formatPrice(p: number) {
    if (p >= 10000000) return `₹${(p / 10000000).toFixed(1)}Cr`;
    if (p >= 100000) return `₹${(p / 100000).toFixed(0)}L`;
    return `₹${p.toLocaleString('en-IN')}`;
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={stitchColors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <Text style={styles.kicker}>Portfolio overview</Text>
        <View style={styles.heroRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>Good morning,</Text>
            <Text style={styles.agentName}>{agent?.name ?? 'Agent'}</Text>
          </View>
          <TouchableOpacity onPress={signOut} style={styles.signOutPill}>
            <Text style={styles.signOutText}>Sign out</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.statsRow}>
        {[
          { label: 'Listings', value: stats.properties },
          { label: 'My leads', value: stats.leads },
          { label: 'Closed', value: stats.deals },
        ].map(s => (
          <View key={s.label} style={styles.statCard}>
            <Text style={styles.statValue}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.sectionKicker}>Quick actions</Text>
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={styles.actionCard}
          onPress={() => router.push('/(agent)/upload')}
          activeOpacity={0.92}
        >
          <View style={[styles.actionIcon, { backgroundColor: stitchColors.primaryFixed }]}>
            <Text style={styles.actionEmoji}>🎙</Text>
          </View>
          <Text style={styles.actionTitle}>Voice listing</Text>
          <Text style={styles.actionSub}>Capture a property in your own words</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionCard}
          onPress={() => router.push('/(agent)/match')}
          activeOpacity={0.92}
        >
          <View style={[styles.actionIcon, { backgroundColor: stitchColors.secondaryContainer }]}>
            <Text style={styles.actionEmoji}>◇</Text>
          </View>
          <Text style={styles.actionTitle}>Client match</Text>
          <Text style={styles.actionSub}>Curate alignments from inventory</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.sectionHead}>
        <Text style={styles.sectionKicker}>Recent properties</Text>
        <TouchableOpacity onPress={() => router.push('/(agent)/upload')}>
          <Text style={styles.sectionLink}>Add new</Text>
        </TouchableOpacity>
      </View>

      {recentProperties.length === 0 ? (
        <View style={styles.emptyPanel}>
          <Text style={styles.emptyTitle}>Your inventory is ready for its first listing</Text>
          <Text style={styles.emptySub}>
            Voice capture keeps details structured—square footage, facing, finishes—in one pass.
          </Text>
          <TouchableOpacity style={styles.primaryCta} onPress={() => router.push('/(agent)/upload')}>
            <Text style={styles.primaryCtaText}>Start voice upload</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.listBlock}>
          {recentProperties.map(prop => (
            <View key={prop.id} style={styles.propCard}>
              <View style={styles.propCardTop}>
                <Text style={styles.propTitle} numberOfLines={2}>
                  {prop.title}
                </Text>
                <Text style={styles.propPrice}>{formatPrice(prop.price)}</Text>
              </View>
              <Text style={styles.propLocality}>{prop.locality}</Text>
              <View
                style={cx(
                  styles.statusChip,
                  prop.status === 'available' && styles.statusChipOk,
                  prop.status === 'deal_closed' && styles.statusChipClosed,
                )}
              >
                <Text
                  style={cx(
                    styles.statusChipText,
                    prop.status === 'available' && styles.statusChipTextDark,
                    prop.status === 'deal_closed' && styles.statusChipTextError,
                  )}
                >
                  {String(prop.status ?? 'new').replace(/_/g, ' ')}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={{ height: 100 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stitchColors.surface },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: stitchColors.surface },
  hero: {
    paddingHorizontal: 24,
    paddingTop: 56,
    paddingBottom: 8,
  },
  kicker: {
    fontFamily: stitchFonts.interBold,
    fontSize: 10,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: stitchColors.onSecondaryContainer,
    marginBottom: 12,
  },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  greeting: {
    fontFamily: stitchFonts.interMedium,
    fontSize: 14,
    color: stitchColors.onSurfaceVariant,
  },
  agentName: {
    fontFamily: stitchFonts.manropeExtraBold,
    fontSize: 32,
    letterSpacing: -0.64,
    color: stitchColors.primary,
    marginTop: 4,
  },
  signOutPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: stitchRadii.pill,
    backgroundColor: stitchColors.surfaceContainerHigh,
  },
  signOutText: {
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 12,
    color: stitchColors.onSurfaceVariant,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 24,
    marginTop: 20,
    marginBottom: 28,
  },
  statCard: {
    flex: 1,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderRadius: stitchRadii.lg,
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 22,
    color: stitchColors.onSurface,
  },
  statLabel: {
    fontFamily: stitchFonts.interMedium,
    fontSize: 11,
    color: stitchColors.onSecondaryContainer,
    marginTop: 4,
  },
  sectionKicker: {
    fontFamily: stitchFonts.interBold,
    fontSize: 10,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    color: stitchColors.onSurfaceVariant,
    paddingHorizontal: 24,
    marginBottom: 12,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    marginTop: 8,
    marginBottom: 12,
  },
  sectionLink: {
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 12,
    color: stitchColors.primaryContainer,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 24,
    marginBottom: 32,
  },
  actionCard: {
    flex: 1,
    backgroundColor: stitchColors.surfaceLowest,
    borderRadius: stitchRadii.xl,
    padding: 18,
    ...stitchShadowAmbient,
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: stitchRadii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  actionEmoji: { fontSize: 20, color: stitchColors.onPrimaryFixed },
  actionTitle: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 15,
    color: stitchColors.onSurface,
    marginBottom: 6,
  },
  actionSub: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 12,
    lineHeight: 18,
    color: stitchColors.onSecondaryContainer,
  },
  listBlock: { paddingHorizontal: 24, gap: 14 },
  propCard: {
    backgroundColor: stitchColors.surfaceLowest,
    borderRadius: stitchRadii.xl,
    padding: 20,
    marginBottom: 14,
    ...stitchShadowAmbient,
  },
  propCardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 8 },
  propTitle: {
    flex: 1,
    fontFamily: stitchFonts.manropeBold,
    fontSize: 16,
    color: stitchColors.onSurface,
    letterSpacing: -0.2,
  },
  propPrice: {
    fontFamily: stitchFonts.manropeSemiBold,
    fontSize: 15,
    color: stitchColors.primary,
  },
  propLocality: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 13,
    color: stitchColors.onSecondaryContainer,
    marginBottom: 12,
  },
  statusChip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: stitchRadii.pill,
    backgroundColor: stitchColors.surfaceContainerHigh,
  },
  statusChipOk: { backgroundColor: stitchColors.primaryFixed },
  statusChipClosed: { backgroundColor: stitchColors.errorContainer },
  statusChipText: {
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    color: stitchColors.onSurfaceVariant,
  },
  statusChipTextDark: { color: stitchColors.onPrimaryFixed },
  statusChipTextError: { color: stitchColors.error },
  emptyPanel: {
    marginHorizontal: 24,
    padding: 28,
    borderRadius: stitchRadii.xl,
    backgroundColor: stitchColors.primaryContainer,
  },
  emptyTitle: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 20,
    color: stitchColors.surfaceLowest,
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  emptySub: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 14,
    lineHeight: 22,
    color: stitchColors.onPrimary,
    opacity: 0.92,
    marginBottom: 20,
  },
  primaryCta: {
    backgroundColor: stitchColors.surfaceLowest,
    borderRadius: stitchRadii.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryCtaText: {
    fontFamily: stitchFonts.interBold,
    fontSize: 14,
    color: stitchColors.primary,
  },
});
