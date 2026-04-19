// app/(agent)/leads.tsx
// Agent leads — Stitch CRM / Architectural Curator

import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { supabase, getCurrentAgent } from '../../lib/supabase';
import { updateLeadStatus } from '../../lib/api';
import { stitchColors, stitchFonts, stitchRadii, stitchShadowAmbient } from '../../lib/stitchTheme';
import { cx } from '../../lib/cx';

const STATUS_STYLES: Record<string, { chip: object; text: string }> = {
  new: { chip: { backgroundColor: stitchColors.primaryFixed }, text: stitchColors.onPrimaryFixed },
  contacted: { chip: { backgroundColor: stitchColors.secondaryContainer }, text: stitchColors.onSecondaryContainer },
  follow_up: { chip: { backgroundColor: stitchColors.surfaceContainerHigh }, text: stitchColors.onSurface },
  site_visit: { chip: { backgroundColor: stitchColors.primaryFixed }, text: stitchColors.onPrimaryFixed },
  negotiating: { chip: { backgroundColor: stitchColors.surfaceContainer }, text: stitchColors.primaryContainer },
  converted: { chip: { backgroundColor: stitchColors.secondaryContainer }, text: stitchColors.onSecondaryContainer },
  lost: { chip: { backgroundColor: stitchColors.errorContainer }, text: stitchColors.error },
};

export default function LeadsScreen() {
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadLeads();
  }, []);

  async function loadLeads() {
    const agent = await getCurrentAgent();
    if (!agent) {
      setLoading(false);
      return;
    }

    const { data } = await supabase
      .from('leads')
      .select(`
        id, client_name, client_phone, source, status,
        created_at, notes,
        properties(title, locality)
      `)
      .eq('assigned_to', agent.id)
      .order('created_at', { ascending: false });

    setLeads(data ?? []);
    setLoading(false);
  }

  async function updateStatus(leadId: string, newStatus: string) {
    try {
      await updateLeadStatus(leadId, newStatus);
      setLeads(prev => prev.map(l => (l.id === leadId ? { ...l, status: newStatus } : l)));
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to update status');
    }
  }

  const statusOptions = ['new', 'contacted', 'follow_up', 'site_visit', 'negotiating', 'converted', 'lost'];

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={stitchColors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.kicker}>Pipeline</Text>
        <Text style={styles.title}>Curator leads</Text>
        <Text style={styles.subtitle}>
          {leads.length} {leads.length === 1 ? 'conversation' : 'conversations'} assigned to you
        </Text>
      </View>

      {leads.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Quiet inbox</Text>
          <Text style={styles.emptySub}>
            Portal inquiries and walk-ins will surface here with source and property context.
          </Text>
        </View>
      ) : (
        leads.map(lead => {
          const st = STATUS_STYLES[lead.status] ?? STATUS_STYLES.new;
          return (
            <View key={lead.id} style={styles.leadCard}>
              <View style={styles.leadTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.leadName}>{lead.client_name || 'Unknown client'}</Text>
                  <Text style={styles.leadPhone}>{lead.client_phone}</Text>
                </View>
                <View style={[styles.statusBadge, st.chip]}>
                  <Text style={[styles.statusBadgeText, { color: st.text }]}>
                    {lead.status.replace('_', ' ')}
                  </Text>
                </View>
              </View>

              {lead.properties && (
                <Text style={styles.leadProperty}>
                  {(lead.properties as any).title} · {(lead.properties as any).locality}
                </Text>
              )}

              <View style={styles.leadMeta}>
                <Text style={styles.leadSource}>via {lead.source.replace('_', ' ')}</Text>
                <Text style={styles.leadDate}>
                  {new Date(lead.created_at).toLocaleDateString('en-IN')}
                </Text>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillScroll}>
                {statusOptions.map(s => {
                  const active = lead.status === s;
                  return (
                    <TouchableOpacity
                      key={s}
                      style={cx(
                        styles.statusPill,
                        active && { backgroundColor: stitchColors.primary },
                      )}
                      onPress={() => updateStatus(lead.id, s)}
                    >
                      <Text
                        style={cx(
                          styles.statusPillText,
                          active && { color: stitchColors.onPrimary, fontFamily: stitchFonts.interBold },
                        )}
                      >
                        {s.replace('_', ' ')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          );
        })
      )}

      <View style={{ height: 100 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stitchColors.surface, paddingTop: 52 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: stitchColors.surface },
  header: { paddingHorizontal: 24, marginBottom: 24 },
  kicker: {
    fontFamily: stitchFonts.interBold,
    fontSize: 10,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: stitchColors.onSecondaryContainer,
    marginBottom: 8,
  },
  title: {
    fontFamily: stitchFonts.manropeExtraBold,
    fontSize: 32,
    letterSpacing: -0.64,
    color: stitchColors.primary,
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 15,
    lineHeight: 22,
    color: stitchColors.onSurfaceVariant,
  },
  emptyCard: {
    marginHorizontal: 24,
    padding: 28,
    borderRadius: stitchRadii.xl,
    backgroundColor: stitchColors.surfaceLowest,
    ...stitchShadowAmbient,
  },
  emptyTitle: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 18,
    color: stitchColors.onSurface,
    marginBottom: 8,
  },
  emptySub: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 14,
    lineHeight: 21,
    color: stitchColors.onSecondaryContainer,
  },
  leadCard: {
    marginHorizontal: 24,
    marginBottom: 16,
    padding: 20,
    borderRadius: stitchRadii.xl,
    backgroundColor: stitchColors.surfaceLowest,
    ...stitchShadowAmbient,
  },
  leadTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  leadName: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 17,
    color: stitchColors.onSurface,
  },
  leadPhone: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 13,
    color: stitchColors.onSecondaryContainer,
    marginTop: 4,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: stitchRadii.pill,
    marginLeft: 8,
  },
  statusBadgeText: {
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  leadProperty: {
    fontFamily: stitchFonts.interMedium,
    fontSize: 13,
    color: stitchColors.primaryContainer,
    marginBottom: 12,
  },
  leadMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  leadSource: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 11,
    color: stitchColors.tertiaryMuted,
  },
  leadDate: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 11,
    color: stitchColors.tertiaryMuted,
  },
  pillScroll: { marginHorizontal: -4 },
  statusPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
    borderRadius: stitchRadii.pill,
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  statusPillText: {
    fontFamily: stitchFonts.interMedium,
    fontSize: 11,
    color: stitchColors.onSurfaceVariant,
    textTransform: 'capitalize',
  },
});
