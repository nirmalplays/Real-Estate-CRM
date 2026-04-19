// app/(agent)/match.tsx
// Client requirements matching screen
// Full implementation comes after matching API is built

import { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  TextInput, StyleSheet, ActivityIndicator, Alert,
} from 'react-native';
import { matchProperties } from '../../lib/api';
import { stitchColors, stitchFonts, stitchRadii, stitchShadowAmbient } from '../../lib/stitchTheme';
import { cx } from '../../lib/cx';

export default function MatchScreen() {
  const [propertyType, setPropertyType] = useState<'house' | 'plot'>('house');
  const [bhk, setBhk] = useState<number | null>(3);
  const [budgetVal, setBudgetVal] = useState('');
  const [locality, setLocality] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  async function handleSearch() {
    setLoading(true); setSearched(true);
    try {
      const res = await matchProperties({
        property_type: propertyType,
        transaction_type: 'sell',
        bhk: bhk ?? undefined,
        localities: locality ? [locality] : undefined,
      });
      setResults(res.results ?? []);
    } catch (e: any) { Alert.alert('Error', e.message); } 
    finally { setLoading(false); }
  }

  function formatPrice(p: number) {
    if (p >= 10000000) return `₹${(p / 10000000).toFixed(1)}Cr`;
    if (p >= 100000) return `₹${(p / 100000).toFixed(0)}L`;
    return `₹${p.toLocaleString('en-IN')}`;
  }

  return (
    <ScrollView style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Refine Matching</Text>
        <Text style={styles.subtitle}>Curating high-precision property alignments for your portfolio.</Text>
      </View>

      <View style={styles.filterCard}>
        {/* Localities */}
        <View style={styles.filterGroup}>
          <Text style={styles.label}>Localities</Text>
          <TextInput 
            style={styles.input} 
            placeholder="Anna Nagar, OMR"
            placeholderTextColor={stitchColors.outline}
            value={locality}
            onChangeText={setLocality}
          />
        </View>

        {/* Budget */}
        <View style={styles.filterGroup}>
          <Text style={styles.label}>Budget Range</Text>
          <TextInput 
            style={styles.input} 
            placeholder="₹75L – ₹2Cr"
            placeholderTextColor={stitchColors.outline}
            value={budgetVal}
            onChangeText={setBudgetVal}
          />
        </View>

        {/* BHK */}
        <View style={styles.filterGroup}>
          <Text style={styles.label}>Bedrooms (BHK)</Text>
          <View style={{flexDirection: 'row', gap: 8, marginTop: 4}}>
            {[2, 3, 4].map(n => (
              <TouchableOpacity
                key={n}
                style={cx(styles.bhkBtn, bhk === n && styles.bhkBtnActive)}
                onPress={() => setBhk(n)}
              >
                <Text style={cx(styles.bhkText, bhk === n && styles.bhkTextActive)}>
                  {n}
                  {n === 4 ? '+' : ''}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Type */}
        <View style={styles.filterGroup}>
          <Text style={styles.label}>Property Type</Text>
          <TextInput 
            style={styles.input} 
            placeholder="Penthouse, villa"
            placeholderTextColor={stitchColors.outline}
          />
        </View>

        <TouchableOpacity
          style={cx(styles.primaryBtn, loading && { opacity: 0.6 })}
          onPress={handleSearch}
          disabled={loading}
        >
          {loading ? <ActivityIndicator color="#fff"/> : <Text style={styles.primaryBtnText}>Sync Matches</Text>}
        </TouchableOpacity>
      </View>

      {searched && (
        <View style={styles.resultsContainer}>
          <View style={styles.resultsHeader}>
            <View>
              <View style={styles.syncBadge}><Text style={styles.syncBadgeText}>Real-Time Sync</Text></View>
              <Text style={styles.resultsTitle}>Priority Matches</Text>
            </View>
          </View>

          {results.map((r, i) => (
             <View key={i} style={styles.resultCard}>
                <View style={styles.imageContainer}>
                  {/* Dummy placeholder for properties without images */}
                  <View style={styles.imagePlaceholder} />
                  <View style={styles.matchScoreBadge}>
                    <Text style={styles.matchScoreValue}>{Math.round(r.score * 100)}%</Text>
                    <Text style={styles.matchScoreLabel}>Match</Text>
                  </View>
                </View>
                <View style={styles.resultDetails}>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16}}>
                    <Text style={styles.resultLocalityLabel}>{r.locality || 'Unknown Area'}</Text>
                    <Text style={styles.resultPriceLabel}>{formatPrice(r.price || 0)}</Text>
                  </View>
                  <Text style={styles.resultHeadline}>{r.title || 'Property'}</Text>
                  <Text style={styles.resultAddress}>{r.location || r.locality || '—'}</Text>

                  <View style={styles.vitalGrid}>
                    <View style={styles.vitalBox}>
                      <Text style={styles.vitalLabel}>Space</Text>
                      <Text style={styles.vitalValue}>{r.area || '2,400'} Sq Ft</Text>
                    </View>
                    <View style={styles.vitalBox}>
                      <Text style={styles.vitalLabel}>Layout</Text>
                      <Text style={styles.vitalValue}>{r.bhk || 2} BHK / {r.bhk?r.bhk+0.5:2.5} Bath</Text>
                    </View>
                  </View>

                  <View style={styles.actionRow}>
                    <TouchableOpacity style={styles.viewDetailsBtn}>
                      <Text style={styles.viewDetailsText}>View Details</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.shareBtn}>
                      <Text style={{fontSize:20}}>↗</Text>
                    </TouchableOpacity>
                  </View>
                </View>
             </View>
          ))}
        </View>
      )}
      <View style={{ height: 80 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stitchColors.surface },
  header: { padding: 24, paddingTop: 64, marginBottom: 16 },
  title: {
    fontFamily: stitchFonts.manropeExtraBold,
    fontSize: 34,
    color: stitchColors.onSurface,
    letterSpacing: -0.68,
    marginBottom: 8,
  },
  subtitle: { fontFamily: stitchFonts.interRegular, fontSize: 17, color: stitchColors.onSurfaceVariant, lineHeight: 26 },

  filterCard: {
    backgroundColor: stitchColors.surfaceLowest,
    marginHorizontal: 24,
    borderRadius: stitchRadii.xl,
    padding: 28,
    marginBottom: 40,
    ...stitchShadowAmbient,
  },
  filterGroup: { marginBottom: 24 },
  label: {
    fontFamily: stitchFonts.interBold,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    color: stitchColors.onSurfaceVariant,
    marginBottom: 8,
  },
  input: {
    height: 48,
    borderBottomWidth: 2,
    borderBottomColor: stitchColors.outlineVariant,
    backgroundColor: stitchColors.surfaceContainerLow,
    paddingHorizontal: 12,
    fontFamily: stitchFonts.interRegular,
    fontSize: 14,
    color: stitchColors.onSurface,
  },
  bhkBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: stitchColors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bhkBtnActive: { backgroundColor: stitchColors.primary, borderColor: stitchColors.primary },
  bhkText: { fontFamily: stitchFonts.interBold, fontSize: 12, color: stitchColors.onSurface },
  bhkTextActive: { color: stitchColors.onPrimary },
  primaryBtn: {
    backgroundColor: stitchColors.primary,
    height: 52,
    borderRadius: stitchRadii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  primaryBtnText: {
    fontFamily: stitchFonts.interBold,
    color: stitchColors.onPrimary,
    fontSize: 14,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },

  resultsContainer: { paddingHorizontal: 24 },
  resultsHeader: { marginBottom: 28 },
  syncBadge: {
    backgroundColor: stitchColors.primaryFixed,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: stitchRadii.pill,
    marginBottom: 14,
  },
  syncBadgeText: {
    fontFamily: stitchFonts.interBold,
    color: stitchColors.onPrimaryFixed,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  resultsTitle: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 28,
    color: stitchColors.primary,
    letterSpacing: -0.5,
  },

  resultCard: {
    backgroundColor: stitchColors.surfaceLowest,
    borderRadius: stitchRadii.lg,
    overflow: 'hidden',
    marginBottom: 28,
    ...stitchShadowAmbient,
  },
  imageContainer: { height: 240, backgroundColor: stitchColors.surfaceContainerHighest, position: 'relative' },
  imagePlaceholder: { flex: 1, backgroundColor: stitchColors.surfaceDim },
  matchScoreBadge: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: stitchColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: stitchColors.surfaceLowest,
    ...{ shadowColor: stitchColors.onSurface, shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  },
  matchScoreValue: { fontFamily: stitchFonts.manropeBold, color: stitchColors.onPrimary, fontSize: 16 },
  matchScoreLabel: {
    fontFamily: stitchFonts.interBold,
    color: stitchColors.onPrimary,
    fontSize: 8,
    textTransform: 'uppercase',
  },

  resultDetails: { padding: 28 },
  resultLocalityLabel: {
    fontFamily: stitchFonts.interBold,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    color: stitchColors.tertiaryMuted,
  },
  resultPriceLabel: {
    fontFamily: stitchFonts.manropeExtraBold,
    fontSize: 22,
    color: stitchColors.onSurface,
  },
  resultHeadline: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 24,
    color: stitchColors.primary,
    lineHeight: 30,
    marginBottom: 8,
  },
  resultAddress: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 14,
    color: stitchColors.onSurfaceVariant,
    marginBottom: 22,
  },

  vitalGrid: { flexDirection: 'row', gap: 14, marginBottom: 28 },
  vitalBox: { flex: 1, backgroundColor: stitchColors.surfaceContainerLow, padding: 14, borderRadius: stitchRadii.sm },
  vitalLabel: {
    fontFamily: stitchFonts.interBold,
    fontSize: 9,
    textTransform: 'uppercase',
    color: stitchColors.tertiaryMuted,
    marginBottom: 4,
  },
  vitalValue: { fontFamily: stitchFonts.manropeSemiBold, fontSize: 14, color: stitchColors.onSurface },

  actionRow: { flexDirection: 'row', gap: 12 },
  viewDetailsBtn: {
    flex: 1,
    backgroundColor: stitchColors.primary,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: stitchRadii.sm,
  },
  viewDetailsText: {
    fontFamily: stitchFonts.interBold,
    color: stitchColors.onPrimary,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  shareBtn: {
    width: 56,
    height: 56,
    backgroundColor: stitchColors.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: stitchRadii.sm,
  },
});
