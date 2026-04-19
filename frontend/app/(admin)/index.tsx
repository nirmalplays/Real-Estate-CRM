// app/(admin)/index.tsx
// Agency admin — Prop Desk style (sidebar + dashboard metrics + charts)

import { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { supabase, getCurrentAgent } from '../../lib/supabase';
import { stitchFonts } from '../../lib/stitchTheme';
import { cx } from '../../lib/cx';

/** Prop Desk palette — dark green shell, mint workspace */
const pd = {
  sidebar: '#1B4332',
  sidebarMuted: 'rgba(216, 243, 220, 0.55)',
  sidebarActive: 'rgba(255, 255, 255, 0.14)',
  sidebarBrand: '#D8F3DC',
  mainBg: '#EDF6F0',
  title: '#1B4332',
  card: '#FFFFFF',
  bar: '#2D6A4F',
  available: '#52B788',
  discussion: '#E9C46A',
  closed: '#E76F51',
  muted: '#57657a',
};

type NavKey = 'dashboard' | 'team' | 'properties' | 'portals' | 'whatsapp' | 'settings';

function normListingStatus(raw: unknown): 'available' | 'in_discussion' | 'deal_closed' {
  const s = String(raw ?? 'available')
    .toLowerCase()
    .replace(/\s+/g, '_');
  if (s.includes('closed') || s === 'deal_closed' || s === 'sold') return 'deal_closed';
  if (s.includes('discussion') || s === 'negotiating') return 'in_discussion';
  return 'available';
}

const NAV_ITEMS: { key: NavKey; label: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { key: 'team', label: 'Team Performance', icon: 'groups' },
  { key: 'properties', label: 'All Properties', icon: 'inventory-2' },
  { key: 'portals', label: 'Portal Posts', icon: 'share' },
  { key: 'whatsapp', label: 'WhatsApp', icon: 'chat' },
  { key: 'settings', label: 'Settings', icon: 'settings' },
];

export default function AdminDashboard() {
  const { width } = useWindowDimensions();
  const isNarrow = width < 720;

  const [me, setMe] = useState<{ id: string; name: string; role: string; agency_id: string } | null>(
    null
  );
  const [agency, setAgency] = useState<{ name: string } | null>(null);
  const [agents, setAgents] = useState<{ id: string; name: string; phone?: string; is_active?: boolean }[]>(
    []
  );
  const [properties, setProperties] = useState<
    { id: string; agent_id: string | null; property_type: string | null; dynamic_fields: Record<string, unknown> | null; created_at: string }[]
  >([]);
  const [leadsCount, setLeadsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [nav, setNav] = useState<NavKey>('dashboard');

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    const user = await getCurrentAgent();
    if (!user || user.role !== 'admin') {
      setLoading(false);
      return;
    }

    setMe({
      id: user.id,
      name: user.name,
      role: user.role,
      agency_id: user.agency_id,
    });

    const { data: agencyData } = await supabase
      .from('agencies')
      .select('name')
      .eq('id', user.agency_id)
      .single();
    setAgency(agencyData);

    const [propRes, leadRes, agentListRes] = await Promise.all([
      supabase
        .from('properties')
        .select('id, agent_id, property_type, dynamic_fields, created_at')
        .eq('agency_id', user.agency_id),
      supabase.from('leads').select('id', { count: 'exact' }).eq('agency_id', user.agency_id),
      supabase
        .from('agents')
        .select('id, name, phone, is_active, created_at')
        .eq('agency_id', user.agency_id)
        .order('created_at', { ascending: false }),
    ]);

    setLeadsCount(leadRes.count ?? 0);
    setAgents(agentListRes.data ?? []);
    setProperties(propRes.data ?? []);
    setLoading(false);
  }

  const stats = useMemo(() => {
    const agentsCount = agents.length;
    const totalListings = properties.length;
    let available = 0;
    let inDiscussion = 0;
    let dealClosed = 0;
    let houses = 0;
    let plots = 0;

    for (const p of properties) {
      const st = normListingStatus(p.dynamic_fields && (p.dynamic_fields as { status?: string }).status);
      if (st === 'available') available++;
      else if (st === 'in_discussion') inDiscussion++;
      else dealClosed++;

      const pt = String(p.property_type || 'house').toLowerCase();
      if (pt === 'plot' || pt === 'land') plots++;
      else houses++;
    }

    const byAgent = new Map<string, number>();
    for (const p of properties) {
      const aid = p.agent_id || '';
      if (!aid) continue;
      byAgent.set(aid, (byAgent.get(aid) || 0) + 1);
    }
    const listingsPerAgent = agents
      .map(a => ({ name: a.name, count: byAgent.get(a.id) || 0 }))
      .filter(x => x.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const maxListings = Math.max(1, ...listingsPerAgent.map(x => x.count));

    const closedByMonth = new Map<string, number>();
    for (const p of properties) {
      const st = normListingStatus(p.dynamic_fields && (p.dynamic_fields as { status?: string }).status);
      if (st !== 'deal_closed') continue;
      const d = new Date(p.created_at);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      closedByMonth.set(iso, (closedByMonth.get(iso) || 0) + 1);
    }
    const closedDealsSeries: [string, number][] = Array.from(closedByMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([iso, count]) => {
        const [y, m] = iso.split('-').map(Number);
        const d = new Date(y, m - 1, 1);
        const label = d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
        return [label, count] as [string, number];
      });

    return {
      agentsCount,
      totalListings,
      available,
      inDiscussion,
      dealClosed,
      houses,
      plots,
      leadsCount,
      listingsPerAgent,
      maxListings,
      closedDealsSeries,
    };
  }, [properties, agents, leadsCount]);

  async function signOut() {
    await supabase.auth.signOut();
  }

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={pd.sidebar} />
      </View>
    );
  }

  if (!me) {
    return (
      <View style={styles.loading}>
        <Text style={styles.deniedText}>Administrator access required.</Text>
      </View>
    );
  }

  const adminDisplayName = me.name;

  function Sidebar() {
    return (
      <View style={cx(styles.sidebar, isNarrow && styles.sidebarNarrow)}>
        <Text style={styles.brand}>Prop Desk</Text>

        <View style={styles.navBlock}>
          {NAV_ITEMS.map(item => {
            const active = nav === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={cx(styles.navRow, active && styles.navRowActive)}
                onPress={() => setNav(item.key)}
                activeOpacity={0.85}
              >
                <MaterialIcons
                  name={item.icon}
                  size={22}
                  color={active ? pd.sidebarBrand : pd.sidebarMuted}
                />
                <Text style={cx(styles.navLabel, active && styles.navLabelActive)}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.sidebarFooter}>
          <Text style={styles.userName} numberOfLines={1}>
            {adminDisplayName.toUpperCase()}
          </Text>
          <Text style={styles.userRole}>ADMIN</Text>
          <TouchableOpacity style={styles.logoutBtn} onPress={signOut}>
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  function StatCard({
    label,
    value,
    icon,
    accent,
    sub,
  }: {
    label: string;
    value: string | number;
    icon: keyof typeof MaterialIcons.glyphMap;
    accent?: string;
    sub?: string;
  }) {
    return (
      <View
        style={cx(
          styles.statCard,
          accent ? { borderTopWidth: 3, borderTopColor: accent } : undefined,
        )}
      >
        <View style={styles.statCardTop}>
          <Text style={cx(styles.statValue, accent ? { color: accent } : undefined)}>{value}</Text>
          <MaterialIcons name={icon} size={22} color={accent || pd.muted} />
        </View>
        <Text style={styles.statLabel}>{label}</Text>
        {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
      </View>
    );
  }

  function DashboardMain() {
    return (
      <>
        <Text style={styles.pageTitle}>Admin Dashboard</Text>
        <Text style={styles.pageSub}>{agency?.name ?? 'Your agency'}</Text>

        <ScrollView
          horizontal={isNarrow}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statRow}
        >
          <StatCard label="TOTAL AGENTS" value={stats.agentsCount} icon="groups" />
          <StatCard
            label="TOTAL LISTINGS"
            value={stats.totalListings}
            icon="inventory-2"
            sub={`${stats.houses} houses · ${stats.plots} plots`}
          />
          <StatCard
            label="AVAILABLE"
            value={stats.available}
            icon="check-circle"
            accent={pd.available}
          />
          <StatCard
            label="IN DISCUSSION"
            value={stats.inDiscussion}
            icon="hourglass-empty"
            accent={pd.discussion}
          />
          <StatCard
            label="DEAL CLOSED"
            value={stats.dealClosed}
            icon="emoji-events"
            accent={pd.closed}
          />
        </ScrollView>

        <View style={[styles.statRow, { marginTop: 4, flexWrap: isNarrow ? 'nowrap' : 'wrap' }]}>
          <StatCard label="TOTAL LEADS" value={leadsCount} icon="person-add" />
        </View>

        <View style={styles.chartsRow}>
          <View style={cx(styles.chartCard, isNarrow && styles.chartFull)}>
            <Text style={styles.chartTitle}>Listings per Agent</Text>
            {stats.listingsPerAgent.length === 0 ? (
              <Text style={styles.chartEmpty}>No listings yet</Text>
            ) : (
              stats.listingsPerAgent.map(row => (
                <View key={row.name} style={styles.barRow}>
                  <Text style={styles.barName} numberOfLines={1}>
                    {row.name}
                  </Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        { width: `${Math.round((row.count / stats.maxListings) * 100)}%` },
                      ]}
                    />
                  </View>
                  <Text style={styles.barCount}>{row.count}</Text>
                </View>
              ))
            )}
          </View>

          <View style={cx(styles.chartCard, isNarrow && styles.chartFull)}>
            <Text style={styles.chartTitle}>Closed Deals per Month</Text>
            {stats.closedDealsSeries.length === 0 ? (
              <Text style={styles.chartEmpty}>
                Closed deals appear when listing status is set to deal closed (or sold).
              </Text>
            ) : (
              <View style={styles.lineChart}>
                {stats.closedDealsSeries.map(([month, count], i) => {
                  const max = Math.max(1, ...stats.closedDealsSeries.map(([, c]) => c));
                  const h = Math.max(8, (count / max) * 72);
                  return (
                    <View key={`${month}-${i}`} style={styles.lineCol}>
                      <View style={[styles.lineDotColumn, { height: 80 }]}>
                        <View style={[styles.lineBar, { height: h }]} />
                      </View>
                      <Text style={styles.lineMonth} numberOfLines={1}>
                        {month}
                      </Text>
                      <Text style={styles.lineVal}>{count}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </View>

        <Text style={styles.sectionHeading}>Recent team</Text>
        {agents.slice(0, 6).map(agent => (
          <View key={agent.id} style={styles.teamRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarTxt}>
                {agent.name
                  .split(' ')
                  .map(n => n[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.teamName}>{agent.name}</Text>
              {agent.phone ? <Text style={styles.teamPhone}>{agent.phone}</Text> : null}
            </View>
            <View style={cx(styles.pill, agent.is_active === false && styles.pillOff)}>
              <Text style={cx(styles.pillTxt, agent.is_active === false && styles.pillTxtOff)}>
                {agent.is_active === false ? 'Inactive' : 'Active'}
              </Text>
            </View>
          </View>
        ))}

        <View style={{ height: 40 }} />
      </>
    );
  }

  function PlaceholderMain(title: string) {
    return (
      <View style={styles.placeholderWrap}>
        <MaterialIcons name="construction" size={48} color={pd.muted} />
        <Text style={styles.pageTitle}>{title}</Text>
        <Text style={styles.placeholderBody}>This section is coming soon.</Text>
      </View>
    );
  }

  function MainContent() {
    switch (nav) {
      case 'dashboard':
        return <DashboardMain />;
      case 'team':
        return PlaceholderMain('Team Performance');
      case 'properties':
        return PlaceholderMain('All Properties');
      case 'portals':
        return PlaceholderMain('Portal Posts');
      case 'whatsapp':
        return PlaceholderMain('WhatsApp');
      case 'settings':
        return PlaceholderMain('Settings');
      default:
        return <DashboardMain />;
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={cx(styles.shell, isNarrow && styles.shellColumn)}>
        {isNarrow ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sidebarScroll}>
            <Sidebar />
          </ScrollView>
        ) : (
          <Sidebar />
        )}
        <ScrollView
          style={styles.mainScroll}
          contentContainerStyle={styles.mainScrollInner}
          showsVerticalScrollIndicator={false}
        >
          {MainContent()}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: pd.mainBg },
  shell: { flex: 1, flexDirection: 'row', backgroundColor: pd.mainBg },
  shellColumn: { flexDirection: 'column' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: pd.mainBg },
  deniedText: { fontFamily: stitchFonts.interSemiBold, color: pd.muted },
  sidebarScroll: { maxHeight: Platform.OS === 'web' ? undefined : 200, backgroundColor: pd.sidebar },
  sidebar: {
    width: 248,
    alignSelf: 'stretch',
    backgroundColor: pd.sidebar,
    paddingTop: 8,
    paddingHorizontal: 12,
    paddingBottom: 20,
    justifyContent: 'space-between',
    minHeight: 520,
  },
  sidebarNarrow: {
    width: 248,
    minHeight: undefined,
    paddingBottom: 12,
  },
  brand: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 22,
    color: pd.sidebarBrand,
    paddingHorizontal: 12,
    paddingVertical: 20,
    letterSpacing: -0.3,
  },
  navBlock: { flex: 1, gap: 4 },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  navRowActive: { backgroundColor: pd.sidebarActive },
  navLabel: {
    fontFamily: stitchFonts.interMedium,
    fontSize: 14,
    color: pd.sidebarMuted,
    flex: 1,
  },
  navLabelActive: { color: pd.sidebarBrand, fontFamily: stitchFonts.interSemiBold },
  sidebarFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
    paddingTop: 16,
    paddingHorizontal: 12,
  },
  userName: {
    fontFamily: stitchFonts.interBold,
    fontSize: 13,
    color: pd.sidebarBrand,
    letterSpacing: 0.5,
  },
  userRole: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 11,
    color: pd.sidebarMuted,
    marginTop: 4,
    marginBottom: 12,
  },
  logoutBtn: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  logoutText: {
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 13,
    color: pd.sidebarBrand,
  },
  mainScroll: { flex: 1 },
  mainScrollInner: { padding: 24, paddingBottom: 48 },
  pageTitle: {
    fontFamily: stitchFonts.manropeExtraBold,
    fontSize: 28,
    color: pd.title,
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  pageSub: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 14,
    color: pd.muted,
    marginBottom: 24,
  },
  statRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 12,
  },
  statCard: {
    width: 160,
    minHeight: 100,
    backgroundColor: pd.card,
    borderRadius: 12,
    padding: 16,
    ...Platform.select({
      web: {
        boxShadow: '0 2px 12px rgba(27, 67, 50, 0.08)',
      },
      default: {
        elevation: 2,
        shadowColor: '#1B4332',
        shadowOpacity: 0.08,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  statCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  statValue: { fontFamily: stitchFonts.manropeBold, fontSize: 26, color: pd.title },
  statLabel: {
    fontFamily: stitchFonts.interBold,
    fontSize: 10,
    color: pd.muted,
    marginTop: 8,
    letterSpacing: 0.8,
  },
  statSub: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 11,
    color: pd.muted,
    marginTop: 6,
  },
  chartsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginTop: 8,
    marginBottom: 24,
  },
  chartCard: {
    flex: 1,
    minWidth: 280,
    backgroundColor: pd.card,
    borderRadius: 12,
    padding: 20,
    ...Platform.select({
      web: { boxShadow: '0 2px 12px rgba(27, 67, 50, 0.08)' },
      default: {
        elevation: 2,
        shadowColor: '#1B4332',
        shadowOpacity: 0.06,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  chartFull: { alignSelf: 'stretch' },
  chartTitle: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 16,
    color: pd.title,
    marginBottom: 16,
  },
  chartEmpty: { fontFamily: stitchFonts.interRegular, fontSize: 14, color: pd.muted, lineHeight: 22 },
  barRow: { marginBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  barName: { width: 120, fontFamily: stitchFonts.interMedium, fontSize: 12, color: pd.title },
  barTrack: {
    flex: 1,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#e8ece9',
    overflow: 'hidden',
  },
  barFill: { height: 10, backgroundColor: pd.bar, borderRadius: 5 },
  barCount: { width: 24, fontFamily: stitchFonts.manropeBold, fontSize: 13, color: pd.title },
  lineChart: { flexDirection: 'row', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' },
  lineCol: { alignItems: 'center', minWidth: 56 },
  lineDotColumn: { justifyContent: 'flex-end', alignItems: 'center', width: 40 },
  lineBar: { width: 8, backgroundColor: pd.bar, borderRadius: 4 },
  lineMonth: {
    marginTop: 8,
    fontFamily: stitchFonts.interMedium,
    fontSize: 11,
    color: pd.muted,
    maxWidth: 72,
    textAlign: 'center',
  },
  lineVal: { fontFamily: stitchFonts.manropeBold, fontSize: 13, color: pd.title, marginTop: 2 },
  sectionHeading: {
    fontFamily: stitchFonts.interBold,
    fontSize: 11,
    letterSpacing: 1.2,
    color: pd.muted,
    textTransform: 'uppercase',
    marginBottom: 12,
    marginTop: 8,
  },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: pd.card,
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    ...Platform.select({
      web: { boxShadow: '0 1px 8px rgba(27, 67, 50, 0.06)' },
      default: { elevation: 1 },
    }),
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#D8F3DC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTxt: { fontFamily: stitchFonts.interBold, fontSize: 13, color: pd.sidebar },
  teamName: { fontFamily: stitchFonts.manropeSemiBold, fontSize: 15, color: pd.title },
  teamPhone: { fontFamily: stitchFonts.interRegular, fontSize: 12, color: pd.muted, marginTop: 2 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#D8F3DC',
  },
  pillOff: { backgroundColor: '#e8ece9' },
  pillTxt: { fontFamily: stitchFonts.interSemiBold, fontSize: 10, color: pd.sidebar },
  pillTxtOff: { color: pd.muted },
  placeholderWrap: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 48,
    paddingHorizontal: 24,
  },
  placeholderBody: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 15,
    color: pd.muted,
    textAlign: 'center',
    marginTop: 8,
  },
});
