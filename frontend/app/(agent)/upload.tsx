// app/(agent)/upload.tsx
// Property upload: select type → voice / paste / form → review → success

import { useState, useRef, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, TextInput,
  StyleSheet, ActivityIndicator, Alert, Image, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { uploadVoice, uploadText, saveProperty } from '../../lib/api';
import { getCurrentAgent } from '../../lib/supabase';
import { stitchColors, stitchFonts } from '../../lib/stitchTheme';
import { cx } from '../../lib/cx';

/** Waveform bars from stitch_upload_screen.html (Tailwind h-* → px at 1:1 scale). */
const STITCH_WAVEFORM: { h: number; o: number }[] = [
  { h: 24, o: 0.2 }, { h: 48, o: 0.3 }, { h: 80, o: 0.4 }, { h: 96, o: 0.6 },
  { h: 64, o: 1 }, { h: 112, o: 1 }, { h: 80, o: 0.6 }, { h: 96, o: 0.4 },
  { h: 48, o: 0.3 }, { h: 32, o: 0.2 },
];

const stitchTextureStyles = StyleSheet.create({
  dotLayer: { ...StyleSheet.absoluteFillObject, opacity: 0.05, overflow: 'hidden' },
  dot: { position: 'absolute', width: 2, height: 2, borderRadius: 1, backgroundColor: 'rgba(45, 106, 79, 0.2)' },
});

function StitchDotTexture() {
  const dots: { x: number; y: number }[] = [];
  for (let row = 0; row < 18; row++) {
    for (let col = 0; col < 10; col++) {
      dots.push({ x: col * 40, y: row * 40 });
    }
  }
  return (
    <View style={stitchTextureStyles.dotLayer} pointerEvents="none">
      {dots.map((p, i) => (
        <View key={i} style={[stitchTextureStyles.dot, { left: p.x, top: p.y }]} />
      ))}
    </View>
  );
}

type Step = 'select' | 'record' | 'form' | 'review' | 'success';
type PropertyType = 'house' | 'plot';
type TransactionType = 'sell' | 'rent' | 'lease';
type Language = 'en' | 'ta' | 'hi';
type EntrySource = 'voice' | 'text' | 'form';

/** Unified portal-aligned listing form (99acres / MagicBricks / NoBroker / OLX). */
const INITIAL_FORM = {
  title: '',
  description: '',
  price_input: '',
  price_unit: 'Cr' as 'L' | 'Cr',
  price_negotiable: 'no',
  locality: '',
  city: '',
  pincode: '',
  facing: '',
  // House — identity & size
  house_type: '',
  bhk: '',
  bathrooms: '1',
  balconies: '0',
  carpet_area_sqft: '',
  built_up_area_sqft: '',
  floor_no: '',
  total_floors: '',
  furnishing: '',
  possession_status: 'ready',
  possession_date: '',
  parking_covered: '0',
  parking_open: '0',
  society_name: '',
  amenities: '',
  // Plot
  plot_use: '',
  area_sqft: '',
  length_ft: '',
  breadth_ft: '',
  open_sides: '',
  construction_done: 'no',
  construction_desc: '',
  boundary_wall: 'no',
  floors_allowed: '',
  is_corner_plot: 'no',
  dtcp_approved: 'no',
};

type FormFields = typeof INITIAL_FORM;

const FACINGS = [
  { key: 'North', label: 'N' },
  { key: 'South', label: 'S' },
  { key: 'East', label: 'E' },
  { key: 'West', label: 'W' },
  { key: 'NE', label: 'NE' },
  { key: 'NW', label: 'NW' },
  { key: 'SE', label: 'SE' },
  { key: 'SW', label: 'SW' },
] as const;

const AMENITY_OPTIONS = [
  'Lift',
  'Power backup',
  'Swimming pool',
  'Gym',
  'Security',
  'Park',
  'Clubhouse',
] as const;

function parsePriceRupees(priceInput: string, unit: 'L' | 'Cr'): number | null {
  const n = Number(String(priceInput).replace(/,/g, ''));
  if (!Number.isFinite(n) || n <= 0) return null;
  if (unit === 'L') return Math.round(n * 100000);
  return Math.round(n * 10000000);
}

function ynBool(s: string): boolean | null {
  const t = s.trim().toLowerCase();
  if (!t) return null;
  if (['y', 'yes', 'true', '1'].includes(t)) return true;
  if (['n', 'no', 'false', '0'].includes(t)) return false;
  return null;
}

function parseBhk(s: string): number | null {
  const t = s.trim();
  if (!t) return null;
  if (t === '4+') return 4;
  const n = parseInt(t, 10);
  return Number.isFinite(n) ? n : null;
}

function buildReviewFromForm(
  fields: FormFields,
  propertyType: PropertyType,
  transactionType: TransactionType,
  forFormEntry: boolean
) {
  const num = (s: string) => {
    const n = Number(String(s).replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  };
  const int = (s: string) => {
    const n = parseInt(String(s).replace(/,/g, ''), 10);
    return Number.isFinite(n) ? n : null;
  };
  const str = (s: string) => {
    const t = s.trim();
    return t ? t : null;
  };

  const price = parsePriceRupees(fields.price_input, fields.price_unit);
  const price_negotiable = fields.price_negotiable === 'yes';

  const amenitiesArr = fields.amenities
    .split('|')
    .map(a => a.trim())
    .filter(Boolean);

  const extracted: Record<string, unknown> = {
    title: str(fields.title),
    description: str(fields.description),
    price,
    price_negotiable,
    locality: str(fields.locality),
    city: str(fields.city),
    pincode: str(fields.pincode),
    facing: str(fields.facing),
    transaction_type: transactionType,
  };

  if (propertyType === 'house') {
    extracted.house_type = str(fields.house_type);
    extracted.bhk = parseBhk(fields.bhk);
    extracted.bathrooms = int(fields.bathrooms);
    extracted.balconies = int(fields.balconies);
    extracted.carpet_area_sqft = num(fields.carpet_area_sqft);
    extracted.built_up_area_sqft = num(fields.built_up_area_sqft);
    extracted.floor_no = int(fields.floor_no);
    extracted.total_floors = int(fields.total_floors);
    extracted.furnishing = str(fields.furnishing);
    extracted.possession = fields.possession_status === 'uc' ? 'under_construction' : 'ready_to_move';
    extracted.possession_date = str(fields.possession_date);
    extracted.parking_covered = int(fields.parking_covered);
    extracted.parking_open = int(fields.parking_open);
    extracted.society_name = str(fields.society_name);
    extracted.amenities = amenitiesArr.length ? amenitiesArr : null;
  } else {
    let area = num(fields.area_sqft);
    const lf = num(fields.length_ft);
    const bf = num(fields.breadth_ft);
    if ((!area || area <= 0) && lf && bf) area = lf * bf;
    extracted.area_sqft = area;
    extracted.length_ft = lf;
    extracted.breadth_ft = bf;
    extracted.plot_sub_type = str(fields.plot_use);
    extracted.open_sides = int(fields.open_sides);
    extracted.boundary_wall = ynBool(fields.boundary_wall);
    extracted.dtcp_approved = ynBool(fields.dtcp_approved);
    extracted.is_corner_plot = ynBool(fields.is_corner_plot);
    extracted.construction_done = ynBool(fields.construction_done);
    extracted.construction_desc = str(fields.construction_desc);
    extracted.floors_allowed = int(fields.floors_allowed);
  }

  if (forFormEntry) {
    const confirmed = Object.entries(extracted)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([field, value]) => ({ field, value }));
    return { extracted, confirmed, warnings: [] as { field: string; value: unknown; reason: string }[] };
  }

  const confirmed: { field: string; value: unknown }[] = [];
  const warnings: { field: string; value: unknown; reason: string }[] = [];
  for (const [field, value] of Object.entries(extracted)) {
    const missing =
      value === null ||
      value === undefined ||
      (typeof value === 'string' && value === '');
    if (missing) {
      warnings.push({ field, value: null, reason: 'not_mentioned' });
    } else {
      confirmed.push({ field, value });
    }
  }

  return { extracted, confirmed, warnings };
}

function FormChipRow({
  label,
  options,
  value,
  onSelect,
}: {
  label: string;
  options: { key: string; label: string }[];
  value: string;
  onSelect: (key: string) => void;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.formLabel}>{label}</Text>
      <View style={styles.chipWrap}>
        {options.map(o => (
          <TouchableOpacity
            key={o.key}
            style={cx(styles.formChip, value === o.key && styles.formChipActive)}
            onPress={() => onSelect(o.key)}
          >
            <Text style={cx(styles.formChipText, value === o.key && styles.formChipTextActive)}>{o.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function FormStepper({
  label,
  value,
  min,
  max,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const show = format ? format(value) : String(value);
  return (
    <View style={styles.stepperBlock}>
      <Text style={styles.formLabel}>{label}</Text>
      <View style={styles.stepperRow}>
        <TouchableOpacity
          style={cx(styles.stepperBtn, value <= min && styles.stepperBtnDisabled)}
          onPress={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
        >
          <Text style={styles.stepperBtnText}>−</Text>
        </TouchableOpacity>
        <Text style={styles.stepperValue}>{show}</Text>
        <TouchableOpacity
          style={cx(styles.stepperBtn, value >= max && styles.stepperBtnDisabled)}
          onPress={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
        >
          <Text style={styles.stepperBtnText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function ToggleYesNo({
  label,
  value,
  onChange,
}: {
  label: string;
  value: 'yes' | 'no';
  onChange: (v: 'yes' | 'no') => void;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.formLabel}>{label}</Text>
      <View style={styles.chipWrap}>
        {(['no', 'yes'] as const).map(v => (
          <TouchableOpacity
            key={v}
            style={cx(styles.formChip, value === v && styles.formChipActive)}
            onPress={() => onChange(v)}
          >
            <Text style={cx(styles.formChipText, value === v && styles.formChipTextActive)}>
              {v === 'yes' ? 'Yes' : 'No'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function toggleAmenityPipe(current: string, name: string) {
  const s = new Set(current.split('|').map(x => x.trim()).filter(Boolean));
  if (s.has(name)) s.delete(name);
  else s.add(name);
  return Array.from(s).join('|');
}

function propertyTypeDisplay(t: PropertyType) {
  return t === 'house' ? 'House' : 'Plot / land';
}

export default function UploadScreen() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('select');
  const [entrySource, setEntrySource] = useState<EntrySource>('voice');
  const [formFields, setFormFields] = useState<FormFields>({ ...INITIAL_FORM });
  const [agentProfile, setAgentProfile] = useState<{ name?: string; phone?: string } | null>(null);

  useEffect(() => {
    if (step !== 'form') return;
    void getCurrentAgent().then(a => {
      if (!a) {
        setAgentProfile(null);
        return;
      }
      const row = a as { name?: string | null; phone?: string | null };
      setAgentProfile({
        name: row.name ?? undefined,
        phone: row.phone ?? undefined,
      });
    });
  }, [step]);

  // Step 1 state
  const [propertyType, setPropertyType] = useState<PropertyType>('house');
  const [transactionType, setTransactionType] = useState<TransactionType>('sell');
  const [language, setLanguage] = useState<Language>('en');

  // Step 2 state
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [pastedText, setPastedText] = useState('');
  const [showTextInput, setShowTextInput] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Step 3 state
  const [transcript, setTranscript] = useState('');
  const [extracted, setExtracted] = useState<any>(null);
  const [confirmed, setConfirmed] = useState<any[]>([]);
  const [warnings, setWarnings] = useState<any[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [processing, setProcessing] = useState(false);

  // Step 4 state
  const [savedProperty, setSavedProperty] = useState<any>(null);

  // --- Recording ---
  async function startRecording() {
    await Audio.requestPermissionsAsync();
    await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });

    const { recording } = await Audio.Recording.createAsync(
      Audio.RecordingOptionsPresets.HIGH_QUALITY
    );
    setRecording(recording);
    setIsRecording(true);
    setRecordingTime(0);

    timerRef.current = setInterval(() => {
      setRecordingTime(t => t + 1);
    }, 1000);
  }

  async function stopRecording() {
    if (!recording) return;

    clearInterval(timerRef.current!);
    setIsRecording(false);
    await recording.stopAndUnloadAsync();

    const uri = recording.getURI();
    setRecording(null);

    if (!uri) { Alert.alert('Recording failed'); return; }

    setProcessing(true);
    try {
      const result = await uploadVoice(uri, propertyType, transactionType, language);
      setTranscript(result.transcript);
      setExtracted(result.extracted);
      setConfirmed(result.confirmed);
      setWarnings(result.warnings);
      setEntrySource('voice');
      setStep('review');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setProcessing(false);
    }
  }

  async function submitText() {
    if (pastedText.trim().length < 10) {
      Alert.alert('Please enter more property details');
      return;
    }
    setProcessing(true);
    try {
      const result = await uploadText(pastedText, propertyType, transactionType, language);
      setTranscript(pastedText);
      setExtracted(result.extracted);
      setConfirmed(result.confirmed);
      setWarnings(result.warnings);
      setEntrySource('text');
      setStep('review');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setProcessing(false);
    }
  }

  function submitForm() {
    const hasTitleOrDesc = formFields.title.trim() || formFields.description.trim();
    const priceNum = parsePriceRupees(formFields.price_input, formFields.price_unit);
    if (!hasTitleOrDesc) {
      Alert.alert('Required', 'Add at least a title or description.');
      return;
    }
    if (!priceNum) {
      Alert.alert('Required', 'Enter price and choose ₹ L (lakhs) or Cr (crores).');
      return;
    }
    if (!formFields.locality.trim()) {
      Alert.alert('Required', 'Enter locality / area (maps pin → auto city & PIN coming soon).');
      return;
    }
    if (!formFields.facing.trim()) {
      Alert.alert('Required', 'Select facing (compass direction).');
      return;
    }
    if (propertyType === 'house') {
      if (!formFields.house_type.trim()) {
        Alert.alert('Required', 'Choose type of house.');
        return;
      }
      if (!formFields.bhk.trim()) {
        Alert.alert('Required', 'Choose BHK.');
        return;
      }
    }
    if (propertyType === 'plot') {
      if (!formFields.plot_use.trim()) {
        Alert.alert('Required', 'Choose residential or commercial plot.');
        return;
      }
      const l = Number(String(formFields.length_ft).replace(/,/g, ''));
      const b = Number(String(formFields.breadth_ft).replace(/,/g, ''));
      const a = Number(String(formFields.area_sqft).replace(/,/g, ''));
      const auto = Number.isFinite(l) && Number.isFinite(b) ? l * b : 0;
      if ((!Number.isFinite(a) || a <= 0) && (!auto || auto <= 0)) {
        Alert.alert('Required', 'Enter total area (sq ft) or both length × breadth (ft) to auto-calculate.');
        return;
      }
    }
    if (photos.length < 3) {
      Alert.alert('Photos required', 'Add at least 3 photos in the form (required for portals).');
      return;
    }
    const { extracted, confirmed, warnings } = buildReviewFromForm(
      formFields,
      propertyType,
      transactionType,
      true
    );
    setExtracted(extracted);
    setConfirmed(confirmed);
    setWarnings(warnings);
    setTranscript('Details entered via structured form (portal-aligned fields).');
    setEntrySource('form');
    setStep('review');
  }

  function setForm<K extends keyof FormFields>(key: K, value: FormFields[K]) {
    setFormFields(prev => ({ ...prev, [key]: value }));
  }

  // --- Photos ---
  async function pickPhotos() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });
    if (!result.canceled) {
      setPhotos(prev => [...prev, ...result.assets.map(a => a.uri)]);
    }
  }

  // --- Save ---
  async function handleSave() {
    if (!extracted) return;
    if (photos.length < 3) {
      Alert.alert('Photos required', 'Add at least 3 photos for portal listing quality.');
      return;
    }
    setProcessing(true);
    try {
      const finalProperty = {
        ...extracted,
        voice_transcript: transcript,
        property_type: propertyType,
        transaction_type: transactionType,
      };
      const result = await saveProperty(finalProperty, photos);
      setSavedProperty(result.property);
      setStep('success');
    } catch (e: any) {
      Alert.alert('Error saving property', e.message);
    } finally {
      setProcessing(false);
    }
  }

  function formatTime(s: number) {
    const m = Math.floor(s / 60).toString().padStart(2, '0');
    const sec = (s % 60).toString().padStart(2, '0');
    return `${m}:${sec}`;
  }

  function formatFieldName(f: string) {
    return f.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  function formatValue(v: any, field?: string) {
    if (v === null || v === undefined) return '—';
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    if (typeof v === 'number' && field === 'price') {
      if (v >= 10000000) return `₹${(v / 10000000).toFixed(2)} Cr`;
      if (v >= 100000) return `₹${(v / 100000).toFixed(1)}L`;
    }
    if (Array.isArray(v)) return v.join(', ');
    return String(v);
  }

  // =============================================================
  // SCREEN 1 — Select type
  // =============================================================
  if (step === 'select') {
    return (
      <ScrollView style={styles.screen}>
        <Text style={styles.navTitle}>Add property</Text>

        <Text style={styles.sectionLabel}>What are you listing?</Text>
        <View style={styles.typeRow}>
          {(['house', 'plot'] as PropertyType[]).map(t => (
            <TouchableOpacity
              key={t}
              style={cx(styles.typeBtn, propertyType === t && styles.typeBtnActive)}
              onPress={() => setPropertyType(t)}
            >
              <Text style={cx(styles.typeBtnLabel, propertyType === t && styles.typeBtnLabelActive)}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </Text>
              <Text style={styles.typeBtnSub}>
                {t === 'house' ? 'Flat, Villa, Independent' : 'Residential, Commercial'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Transaction</Text>
        <View style={styles.pillRow}>
          {(['sell', 'rent', 'lease'] as TransactionType[]).map(t => (
            <TouchableOpacity
              key={t}
              style={cx(styles.pill, transactionType === t && styles.pillActive)}
              onPress={() => setTransactionType(t)}
            >
              <Text style={cx(styles.pillText, transactionType === t && styles.pillTextActive)}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Voice language (when using voice)</Text>
        <View style={styles.pillRow}>
          {([['en', 'English'], ['ta', 'தமிழ்'], ['hi', 'हिंदी']] as [Language, string][]).map(([code, label]) => (
            <TouchableOpacity
              key={code}
              style={cx(styles.pill, language === code && styles.pillActive)}
              onPress={() => setLanguage(code)}
            >
              <Text style={cx(styles.pillText, language === code && styles.pillTextActive)}>
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => {
            setFormFields({ ...INITIAL_FORM });
            setPhotos([]);
            setStep('form');
          }}
        >
          <Text style={styles.primaryBtnText}>Use structured form</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.secondaryBtn} onPress={() => setStep('record')}>
          <Text style={styles.secondaryBtnText}>Use voice or paste text</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // =============================================================
  // SCREEN 2 — Record voice (layout from stitch_upload_screen.html)
  // =============================================================
  if (step === 'record') {
    return (
      <SafeAreaView style={styles.stitchScreen} edges={['top']}>
        {/* Top app bar — Stitch */}
        <View style={styles.stitchTopBar}>
          <TouchableOpacity
            hitSlop={12}
            style={styles.stitchTopBarLeft}
            onPress={() => setStep('select')}
          >
            <MaterialIcons name="arrow-back" size={24} color="#0f172a" />
            <View>
              <Text style={styles.stitchTopBarTitle}>Voice & text</Text>
              <Text style={styles.stitchTopBarSubtitle}>{propertyTypeDisplay(propertyType)}</Text>
            </View>
          </TouchableOpacity>
          <View style={styles.stitchAvatar}>
            <MaterialIcons name="person" size={20} color="#64748b" />
          </View>
        </View>

        <View style={styles.stitchMain}>
          <StitchDotTexture />

          {processing ? (
            <View style={styles.processingBox}>
              <ActivityIndicator size="large" color={stitchColors.primary} />
              <Text style={styles.processingText}>Transcribing spatial details...</Text>
            </View>
          ) : showTextInput ? (
            <ScrollView style={styles.stitchScroll} contentContainerStyle={styles.stitchScrollInner}>
              <TextInput
                style={styles.textArea}
                multiline
                numberOfLines={6}
                placeholder="Example: 3BHK flat Anna Nagar, 1200 sqft, east facing, 75 lakhs..."
                placeholderTextColor="#9ca3af"
                value={pastedText}
                onChangeText={setPastedText}
                textAlignVertical="top"
              />
              <TouchableOpacity style={styles.primaryBtn} onPress={submitText}>
                <Text style={styles.primaryBtnText}>Extract fields</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowTextInput(false)}>
                <Text style={styles.secondaryBtnText}>Back to voice</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : (
            <View style={styles.stitchRecordBody}>
              <View style={styles.stitchBadge}>
                <Text style={styles.stitchBadgeText}>New Curator Note</Text>
              </View>

              <View style={styles.stitchWaveform}>
                {STITCH_WAVEFORM.map((bar, i) => (
                  <View
                    key={i}
                    style={[
                      styles.stitchWaveBar,
                      {
                        height: isRecording ? Math.min(bar.h * 1.35, 120) : bar.h,
                        opacity: isRecording ? Math.min(1, bar.o + 0.15) : bar.o * 0.85,
                      },
                    ]}
                  />
                ))}
              </View>

              <View style={styles.stitchMicWrap}>
                <View style={styles.stitchMicOuterRing} />
                <TouchableOpacity
                  style={cx(styles.stitchMicBtn, isRecording && styles.stitchMicBtnRecording)}
                  onPress={isRecording ? stopRecording : startRecording}
                  activeOpacity={0.9}
                >
                  <MaterialIcons name="mic" size={56} color={stitchColors.onPrimary} />
                </TouchableOpacity>
              </View>

              <Text style={styles.stitchHeadline}>
                {isRecording ? formatTime(recordingTime) : 'Tap to Record'}
              </Text>
              <Text style={styles.stitchSubline}>
                {isRecording
                  ? 'Listening…'
                  : 'Describe the spatial feeling, materials, and lighting of the property.'}
              </Text>

              <TouchableOpacity
                style={styles.stitchCancelBtn}
                onPress={() => setStep('select')}
                hitSlop={8}
              >
                <Text style={styles.stitchCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setShowTextInput(true)} hitSlop={8}>
                <Text style={styles.stitchPasteLink}>Paste text instead</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setFormFields({ ...INITIAL_FORM });
                  setStep('form');
                }}
                hitSlop={8}
              >
                <Text style={[styles.stitchPasteLink, { marginTop: 12 }]}>Fill structured form instead</Text>
              </TouchableOpacity>

              {/* Floating card — Stitch “Active Listing” */}
              <View style={styles.stitchListingCard} pointerEvents="none">
                <View style={styles.stitchListingCardHeader}>
                  <MaterialIcons name="domain" size={20} color={stitchColors.primary} />
                  <Text style={styles.stitchListingLabel}>Active Listing</Text>
                </View>
                <Text style={styles.stitchListingTitle}>Penthouse at The Spire</Text>
                <Text style={styles.stitchListingId}>ID: #4429-AX</Text>
              </View>
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // =============================================================
  // SCREEN — Structured form (house / plot)
  // =============================================================
  if (step === 'form') {
    const formLabel = (text: string) => <Text style={styles.formLabel}>{text}</Text>;
    const formInput = (
      key: keyof FormFields,
      placeholder: string,
      opts?: { multiline?: boolean; keyboardType?: 'default' | 'numeric' | 'phone-pad' }
    ) => (
      <TextInput
        style={cx(styles.formInput, opts?.multiline && styles.formInputMultiline)}
        placeholder={placeholder}
        placeholderTextColor={stitchColors.outline}
        value={formFields[key]}
        onChangeText={t => setForm(key, t)}
        keyboardType={opts?.keyboardType ?? 'default'}
        multiline={!!opts?.multiline}
        textAlignVertical={opts?.multiline ? 'top' : 'center'}
      />
    );

    const lf = Number(String(formFields.length_ft).replace(/,/g, ''));
    const bf = Number(String(formFields.breadth_ft).replace(/,/g, ''));
    const computedPlotSqft =
      Number.isFinite(lf) && Number.isFinite(bf) && lf > 0 && bf > 0 ? Math.round(lf * bf) : null;

    return (
      <SafeAreaView style={styles.stitchScreen} edges={['top']}>
        <View style={styles.stitchTopBar}>
          <TouchableOpacity
            hitSlop={12}
            style={styles.stitchTopBarLeft}
            onPress={() => setStep('select')}
          >
            <MaterialIcons name="arrow-back" size={24} color="#0f172a" />
            <View style={styles.stitchTopBarTitleBlock}>
              <Text style={styles.stitchTopBarTitle}>Listing form</Text>
              <Text style={styles.stitchTopBarSubtitle}>{propertyTypeDisplay(propertyType)}</Text>
            </View>
          </TouchableOpacity>
          <View style={styles.stitchTopBarRight}>
            <TouchableOpacity
              style={styles.stitchHeaderActionBtn}
              onPress={() => setStep('record')}
              accessibilityRole="button"
              accessibilityLabel="Continue to voice and text"
            >
              <MaterialIcons name="mic" size={22} color={stitchColors.primaryContainer} />
            </TouchableOpacity>
            <View style={styles.stitchAvatar}>
              <MaterialIcons name="article" size={20} color="#64748b" />
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={styles.formHeaderVoiceHint}
          onPress={() => setStep('record')}
          accessibilityRole="button"
          accessibilityLabel="Continue to voice and text"
        >
          <MaterialIcons name="mic" size={18} color={stitchColors.secondary} />
          <Text style={styles.formHeaderVoiceLink}>Continue to voice & text</Text>
        </TouchableOpacity>

        <ScrollView
          style={styles.formScroll}
          contentContainerStyle={styles.formScrollInner}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.listingTypeBanner}>
            <Text style={styles.listingTypeBannerLabel}>Listing type</Text>
            <Text style={styles.listingTypeBannerValue}>{propertyTypeDisplay(propertyType)}</Text>
            <Text style={styles.listingTypeBannerHint}>
              Change on the previous screen (Add property).
            </Text>
          </View>

          <Text style={styles.formHint}>
            Unified fields for major portals (99acres, MagicBricks, NoBroker, OLX). Maps pin → auto
            city/PIN can be wired later; enter locality manually for now.
          </Text>

          <Text style={styles.formSection}>Transaction</Text>
          <FormChipRow
            label="Transaction type *"
            options={[
              { key: 'sell', label: 'Sell' },
              { key: 'rent', label: 'Rent' },
              { key: 'lease', label: 'Lease' },
            ]}
            value={transactionType}
            onSelect={k => setTransactionType(k as TransactionType)}
          />

          <Text style={styles.formSection}>Location & identity</Text>
          {formLabel('Title *')}
          {formInput(
            'title',
            propertyType === 'plot' ? 'e.g. CMDA-approved plot Velachery' : 'e.g. 3BHK east-facing in gated community'
          )}
          {formLabel('Description (voice/text can AI-fill later)')}
          {formInput('description', 'Road width, approvals, USPs…', { multiline: true })}

          {formLabel(`Price (${formFields.price_unit === 'L' ? '₹ lakhs' : '₹ crores'}) *`)}
          {formInput('price_input', formFields.price_unit === 'L' ? 'e.g. 75' : 'e.g. 1.25', {
            keyboardType: 'numeric',
          })}
          <FormChipRow
            label="Price unit"
            options={[
              { key: 'L', label: 'Lakhs (L)' },
              { key: 'Cr', label: 'Crores (Cr)' },
            ]}
            value={formFields.price_unit}
            onSelect={k => setForm('price_unit', k as 'L' | 'Cr')}
          />
          <ToggleYesNo
            label="Price negotiable"
            value={formFields.price_negotiable === 'yes' ? 'yes' : 'no'}
            onChange={v => setForm('price_negotiable', v)}
          />

          {formLabel('Locality / area * (maps pin → auto-fill soon)')}
          {formInput('locality', 'e.g. Anna Nagar, Velachery')}
          {formLabel('City')}
          {formInput('city', 'Chennai, Bangalore…')}
          {formLabel('PIN code')}
          {formInput('pincode', '600040', { keyboardType: 'phone-pad' })}

          <Text style={styles.formSection}>Facing (compass)</Text>
          <FormChipRow
            label="Facing"
            options={FACINGS.map(f => ({ key: f.key, label: f.label }))}
            value={formFields.facing}
            onSelect={k => setForm('facing', k)}
          />

          {propertyType === 'house' ? (
            <>
              <Text style={styles.formSection}>House — identity</Text>
              <FormChipRow
                label="Type of house *"
                options={[
                  { key: 'flat', label: 'Flat' },
                  { key: 'villa', label: 'Villa' },
                  { key: 'independent_house', label: 'Indep.' },
                  { key: 'builder_floor', label: 'Bld floor' },
                  { key: 'studio', label: 'Studio' },
                ]}
                value={formFields.house_type}
                onSelect={k => setForm('house_type', k)}
              />
              <FormChipRow
                label="BHK *"
                options={['1', '2', '3', '4', '4+'].map(x => ({ key: x, label: x }))}
                value={formFields.bhk}
                onSelect={k => setForm('bhk', k)}
              />

              <Text style={styles.formSection}>Size & layout</Text>
              {formLabel('Carpet area (sq ft)')}
              {formInput('carpet_area_sqft', '1200', { keyboardType: 'numeric' })}
              {formLabel('Built-up area (sq ft)')}
              {formInput('built_up_area_sqft', '1400', { keyboardType: 'numeric' })}
              <FormStepper
                label="Bathrooms"
                value={Math.min(4, Math.max(1, parseInt(formFields.bathrooms, 10) || 1))}
                min={1}
                max={4}
                format={v => (v >= 4 ? '4+' : String(v))}
                onChange={v => setForm('bathrooms', v >= 4 ? '4' : String(v))}
              />
              <FormStepper
                label="Balconies"
                value={Math.min(3, Math.max(0, parseInt(formFields.balconies, 10) || 0))}
                min={0}
                max={3}
                format={v => (v >= 3 ? '3+' : String(v))}
                onChange={v => setForm('balconies', v >= 3 ? '3' : String(v))}
              />
              <FormStepper
                label="Floor no. (ground = 0)"
                value={Math.min(50, Math.max(0, parseInt(formFields.floor_no, 10) || 0))}
                min={0}
                max={50}
                onChange={v => setForm('floor_no', String(v))}
              />
              <FormStepper
                label="Total floors in building"
                value={Math.min(80, Math.max(1, parseInt(formFields.total_floors, 10) || 1))}
                min={1}
                max={80}
                onChange={v => setForm('total_floors', String(v))}
              />

              <Text style={styles.formSection}>Condition & features</Text>
              <FormChipRow
                label="Furnishing"
                options={[
                  { key: 'unfurnished', label: 'Unfurnished' },
                  { key: 'semi-furnished', label: 'Semi' },
                  { key: 'fully-furnished', label: 'Full' },
                ]}
                value={formFields.furnishing}
                onSelect={k => setForm('furnishing', k)}
              />
              <FormChipRow
                label="Ready / under construction"
                options={[
                  { key: 'ready', label: 'Ready' },
                  { key: 'uc', label: 'Under const.' },
                ]}
                value={formFields.possession_status}
                onSelect={k => setForm('possession_status', k as 'ready' | 'uc')}
              />
              {formFields.possession_status === 'uc' && (
                <>
                  {formLabel('Possession date (approx.)')}
                  {formInput('possession_date', 'YYYY-MM-DD')}
                </>
              )}
              <FormStepper
                label="Covered parking"
                value={Math.min(10, Math.max(0, parseInt(formFields.parking_covered, 10) || 0))}
                min={0}
                max={10}
                onChange={v => setForm('parking_covered', String(v))}
              />
              <FormStepper
                label="Open parking"
                value={Math.min(10, Math.max(0, parseInt(formFields.parking_open, 10) || 0))}
                min={0}
                max={10}
                onChange={v => setForm('parking_open', String(v))}
              />
              {formLabel('Society / building name')}
              {formInput('society_name', 'Project name for portal matching')}
              <Text style={[styles.formLabel, { marginTop: 8 }]}>Amenities (tap to toggle)</Text>
              <View style={styles.chipWrap}>
                {AMENITY_OPTIONS.map(opt => {
                  const on = formFields.amenities.split('|').includes(opt);
                  return (
                    <TouchableOpacity
                      key={opt}
                      style={cx(styles.formChip, on && styles.formChipActive)}
                      onPress={() =>
                        setForm('amenities', toggleAmenityPipe(formFields.amenities, opt))
                      }
                    >
                      <Text style={cx(styles.formChipText, on && styles.formChipTextActive)}>
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          ) : (
            <>
              <Text style={styles.formSection}>Plot / land</Text>
              <FormChipRow
                label="Type *"
                options={[
                  { key: 'residential', label: 'Residential' },
                  { key: 'commercial', label: 'Commercial' },
                ]}
                value={formFields.plot_use}
                onSelect={k => setForm('plot_use', k)}
              />
              {formLabel('Total area (sq ft) — optional if L×B set')}
              {formInput('area_sqft', '2400', { keyboardType: 'numeric' })}
              {formLabel('Length (ft)')}
              {formInput('length_ft', '60', { keyboardType: 'numeric' })}
              {formLabel('Breadth (ft)')}
              {formInput('breadth_ft', '40', { keyboardType: 'numeric' })}
              {computedPlotSqft != null && (
                <Text style={styles.computedHint}>
                  Auto-calculated area: {computedPlotSqft.toLocaleString('en-IN')} sq ft (L × B)
                </Text>
              )}
              <FormChipRow
                label="Open sides"
                options={['1', '2', '3', '4'].map(x => ({ key: x, label: x }))}
                value={formFields.open_sides}
                onSelect={k => setForm('open_sides', k)}
              />
              <ToggleYesNo
                label="Construction on plot?"
                value={formFields.construction_done === 'yes' ? 'yes' : 'no'}
                onChange={v => setForm('construction_done', v)}
              />
              {formFields.construction_done === 'yes' && (
                <>
                  {formLabel('What is built?')}
                  {formInput('construction_desc', 'Describe structure on plot', { multiline: true })}
                </>
              )}
              <ToggleYesNo
                label="Boundary wall"
                value={formFields.boundary_wall === 'yes' ? 'yes' : 'no'}
                onChange={v => setForm('boundary_wall', v)}
              />
              <FormStepper
                label="Floors allowed (authority max)"
                value={Math.min(20, Math.max(0, parseInt(formFields.floors_allowed, 10) || 0))}
                min={0}
                max={20}
                onChange={v => setForm('floors_allowed', String(v))}
              />
              <ToggleYesNo
                label="Corner plot"
                value={formFields.is_corner_plot === 'yes' ? 'yes' : 'no'}
                onChange={v => setForm('is_corner_plot', v)}
              />
              <ToggleYesNo
                label="DTCP / CMDA approved"
                value={formFields.dtcp_approved === 'yes' ? 'yes' : 'no'}
                onChange={v => setForm('dtcp_approved', v)}
              />
            </>
          )}

          <Text style={styles.formSection}>Photos (min 3 for portals)</Text>
          <Text style={styles.formPhotoHint}>
            {photos.length} of 3+ added — tap + to pick from gallery. Same photos go to review & save.
          </Text>
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            style={styles.formPhotoScroll}
            contentContainerStyle={styles.formPhotoRow}
          >
            {photos.map((uri, i) => (
              <Image key={`${uri}-${i}`} source={{ uri }} style={styles.formPhotoThumb} />
            ))}
            <TouchableOpacity style={styles.formAddPhotoBtn} onPress={pickPhotos}>
              <Text style={styles.formAddPhotoPlus}>+</Text>
            </TouchableOpacity>
          </ScrollView>

          <Text style={styles.formSection}>Listing contact</Text>
          <View style={styles.agentCard}>
            <Text style={styles.agentCardHint}>Shown on portals — from your agent profile</Text>
            <Text style={styles.agentCardName}>{agentProfile?.name ?? '—'}</Text>
            <Text style={styles.agentCardMeta}>{agentProfile?.phone ?? 'Add phone in profile'}</Text>
          </View>

          <TouchableOpacity style={styles.primaryBtn} onPress={submitForm}>
            <Text style={styles.primaryBtnText}>Review & continue</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => setStep('record')}>
            <Text style={styles.secondaryBtnText}>Continue to voice & text</Text>
          </TouchableOpacity>
          <View style={{ height: 48 }} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // =============================================================
  // SCREEN 3 — Review AI-extracted fields
  // =============================================================
  if (step === 'review') {
    return (
      <ScrollView style={styles.screen}>
        <Text style={styles.navTitle}>Review details</Text>

        <View style={styles.reviewListingTypeCard}>
          <Text style={styles.reviewListingTypeLabel}>Property type</Text>
          <Text style={styles.reviewListingTypeValue}>{propertyTypeDisplay(propertyType)}</Text>
        </View>

        {/* Transcript */}
        <View style={styles.transcriptBox}>
          <Text style={styles.transcriptLabel}>
            {entrySource === 'form' ? 'Source' : 'What you said'}
          </Text>
          <Text style={styles.transcriptText}>{transcript}</Text>
        </View>

        {/* Confirmed fields */}
        <Text style={styles.sectionLabel}>
          {entrySource === 'form' ? 'Form fields' : 'AI extracted these fields'}
        </Text>
        <View style={styles.fieldCard}>
          {confirmed.map(({ field, value }) => (
            <View key={field} style={styles.fieldRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>{formatFieldName(field)}</Text>
                <Text style={styles.fieldValue}>{formatValue(value, field)}</Text>
              </View>
              <View style={styles.fieldOk}>
                <Text style={{ fontSize: 10, color: '#27500A' }}>✓</Text>
              </View>
            </View>
          ))}

          {warnings.map(({ field, value, reason }) => (
            <View key={field} style={[styles.fieldRow, styles.fieldRowWarn]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: '#854F0B' }]}>{formatFieldName(field)}</Text>
                <Text style={[styles.fieldValue, { color: '#633806' }]}>
                  {reason === 'not_mentioned' ? 'Not mentioned — tap to add' : `${formatValue(value, field)} — tap to confirm`}
                </Text>
              </View>
              <View style={styles.fieldWarn}>
                <Text style={{ fontSize: 10, color: '#854F0B' }}>!</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Photos */}
        <Text style={styles.sectionLabel}>Photos (min 3 for portals)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {photos.map((uri, i) => (
              <Image key={i} source={{ uri }} style={styles.photoThumb} />
            ))}
            <TouchableOpacity style={styles.addPhotoBtn} onPress={pickPhotos}>
              <Text style={{ fontSize: 24, color: '#9ca3af' }}>+</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        <TouchableOpacity
          style={cx(styles.primaryBtn, processing && styles.btnDisabled)}
          onPress={handleSave}
          disabled={processing}
        >
          {processing
            ? <ActivityIndicator color={stitchColors.onPrimary} />
            : <Text style={styles.primaryBtnText}>Save property</Text>}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => setStep(entrySource === 'form' ? 'form' : 'record')}
        >
          <Text style={styles.secondaryBtnText}>
            {entrySource === 'form' ? 'Edit form' : entrySource === 'text' ? 'Back to paste text' : 'Re-record voice'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // =============================================================
  // SCREEN 4 — Success
  // =============================================================
  return (
    <View style={[styles.screen, styles.successScreen]}>
      <View style={styles.successIcon}>
        <Text style={{ fontSize: 32 }}>✓</Text>
      </View>
      <Text style={styles.successTitle}>Property saved</Text>
      <Text style={styles.successSub}>
        {savedProperty?.title}
        {'\n'}
        <Text style={styles.successPropertyKind}>{propertyTypeDisplay(propertyType)}</Text>
        {'\n'}Added to your agency inventory
      </Text>
      <Text style={styles.successNote}>
        Embedding and amenities generating in background...
      </Text>

      <TouchableOpacity
        style={[styles.primaryBtn, { marginTop: 24 }]}
        onPress={() => {
          setStep('select');
          setPhotos([]);
          setExtracted(null);
          setPastedText('');
          setRecordingTime(0);
          setFormFields({ ...INITIAL_FORM });
          setEntrySource('voice');
        }}
      >
        <Text style={styles.primaryBtnText}>Add another property</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.secondaryBtn}
        onPress={() => router.replace('/(agent)')}
      >
        <Text style={styles.secondaryBtnText}>Go to home</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stitchColors.surface, paddingTop: 52 },
  stitchScreen: { flex: 1, backgroundColor: stitchColors.surface },
  stitchTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    height: 56,
    backgroundColor: stitchColors.surfaceBright,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: stitchColors.outlineVariant,
    ...Platform.select({
      ios: { shadowColor: stitchColors.primary, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 1 } },
      android: { elevation: 2 },
    }),
  },
  stitchTopBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 16, flex: 1, minWidth: 0 },
  stitchTopBarTitleBlock: { flex: 1, minWidth: 0 },
  stitchTopBarRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stitchHeaderActionBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: stitchColors.primaryFixed,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: stitchColors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formHeaderVoiceHint: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 24,
    backgroundColor: 'rgba(218, 226, 253, 0.35)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(198,198,205,0.35)',
  },
  formHeaderVoiceLink: {
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 13,
    color: stitchColors.primaryContainer,
    textDecorationLine: 'underline',
  },
  formPhotoHint: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 13,
    color: stitchColors.onSurfaceVariant,
    paddingHorizontal: 24,
    marginBottom: 10,
    lineHeight: 20,
  },
  formPhotoScroll: { marginBottom: 8 },
  formPhotoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
  formPhotoThumb: { width: 88, height: 88, borderRadius: 12 },
  formAddPhotoBtn: {
    width: 88,
    height: 88,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: stitchColors.outlineVariant,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  formAddPhotoPlus: { fontSize: 24, color: stitchColors.outline },
  stitchTopBarTitle: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 18,
    color: stitchColors.primaryContainer,
    letterSpacing: -0.3,
  },
  stitchTopBarSubtitle: {
    fontFamily: stitchFonts.interMedium,
    fontSize: 13,
    color: stitchColors.secondary,
    marginTop: 2,
  },
  stitchAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: stitchColors.surfaceContainerHigh,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(198,198,205,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stitchMain: { flex: 1, position: 'relative' },
  stitchScroll: { flex: 1 },
  stitchScrollInner: { paddingBottom: 32, paddingTop: 8 },
  stitchRecordBody: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingTop: 8,
    paddingBottom: 120,
  },
  stitchBadge: {
    marginBottom: 32,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  stitchBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: stitchColors.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 3.2,
  },
  stitchWaveform: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
    height: 128,
    marginBottom: 48,
  },
  stitchWaveBar: {
    width: 6,
    borderRadius: 3,
    backgroundColor: stitchColors.primary,
  },
  stitchMicWrap: {
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  stitchMicOuterRing: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(45, 106, 79, 0.12)',
  },
  stitchMicBtn: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: stitchColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: stitchColors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 16,
  },
  stitchMicBtnRecording: {
    backgroundColor: '#b91c1c',
  },
  stitchHeadline: {
    fontFamily: stitchFonts.manropeExtraBold,
    fontSize: 24,
    color: stitchColors.primary,
    marginTop: 28,
    marginBottom: 8,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  stitchSubline: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 16,
    color: stitchColors.onSurfaceVariant,
    textAlign: 'center',
    lineHeight: 24,
    maxWidth: 320,
    paddingHorizontal: 8,
  },
  stitchCancelBtn: { marginTop: 40, paddingVertical: 12, paddingHorizontal: 32 },
  stitchCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ba1a1a',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  stitchPasteLink: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '500',
    color: '#515f74',
    textDecorationLine: 'underline',
  },
  stitchListingCard: {
    position: 'absolute',
    left: 16,
    bottom: Platform.OS === 'ios' ? 8 : 12,
    maxWidth: 256,
    padding: 20,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceLowest,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: stitchColors.outlineVariant,
    ...Platform.select({
      ios: { shadowColor: stitchColors.primary, shadowOpacity: 0.08, shadowRadius: 12 },
      android: { elevation: 3 },
    }),
  },
  stitchListingCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  stitchListingLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#45464d',
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  stitchListingTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  stitchListingId: { fontSize: 12, color: '#45464d', marginTop: 4 },

  navTitle: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 24,
    color: stitchColors.primary,
    marginBottom: 12,
    paddingHorizontal: 24,
  },
  reviewListingTypeCard: {
    marginHorizontal: 24,
    marginBottom: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: stitchColors.primaryFixed,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: stitchColors.outlineVariant,
  },
  reviewListingTypeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: stitchColors.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  reviewListingTypeValue: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 20,
    color: stitchColors.primary,
  },
  listingTypeBanner: {
    marginHorizontal: 24,
    marginBottom: 8,
    padding: 16,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: stitchColors.outlineVariant,
  },
  listingTypeBannerLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: stitchColors.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  listingTypeBannerValue: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 18,
    color: stitchColors.primary,
    marginBottom: 6,
  },
  listingTypeBannerHint: {
    fontSize: 12,
    color: stitchColors.onSurfaceVariant,
    lineHeight: 18,
  },
  sectionLabel: {
    fontSize: 12, fontWeight: '600', color: stitchColors.onSurfaceVariant,
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12, paddingHorizontal: 24
  },
  typeRow: { flexDirection: 'row', gap: 12, marginBottom: 32, paddingHorizontal: 24 },
  typeBtn: {
    flex: 1,
    padding: 20,
    borderRadius: 16,
    backgroundColor: stitchColors.surfaceLowest,
    borderWidth: 2,
    borderColor: 'transparent',
    elevation: 1,
    shadowColor: stitchColors.primary,
    shadowOpacity: 0.06,
    shadowRadius: 16,
  },
  typeBtnActive: { backgroundColor: stitchColors.primaryFixed, borderColor: stitchColors.primary },
  typeBtnLabel: { fontSize: 16, fontWeight: '700', color: stitchColors.onSurface, marginBottom: 4 },
  typeBtnLabelActive: { color: stitchColors.primaryContainer },
  typeBtnSub: { fontSize: 12, color: stitchColors.onSurfaceVariant },
  pillRow: { flexDirection: 'row', gap: 8, marginBottom: 32, flexWrap: 'wrap', paddingHorizontal: 24 },
  pill: {
    paddingHorizontal: 20, paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: stitchColors.surfaceLowest,
  },
  pillActive: { backgroundColor: stitchColors.primaryFixed },
  pillText: { fontSize: 14, color: stitchColors.onSurface },
  pillTextActive: { color: stitchColors.primaryContainer, fontWeight: '700' },
  primaryBtn: {
    height: 56,
    borderRadius: 12,
    backgroundColor: stitchColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    marginHorizontal: 24,
  },
  primaryBtnText: { fontSize: 16, fontWeight: '600', color: stitchColors.onPrimary },
  secondaryBtn: {
    height: 56, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center', marginBottom: 12, marginHorizontal: 24
  },
  secondaryBtnText: { fontSize: 16, fontWeight: '500', color: stitchColors.secondary },
  btnDisabled: { opacity: 0.6 },
  micBtnActive: { backgroundColor: '#ffdad6' },
  recordHint: { fontSize: 14, color: stitchColors.primaryContainer, fontWeight: '600' },
  recordTip: { fontSize: 12, color: stitchColors.onSurfaceVariant, textAlign: 'center' },
  altRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 24 },
  altBtn: {
    flex: 1, height: 48, borderRadius: 8,
    backgroundColor: stitchColors.surfaceLowest,
    alignItems: 'center', justifyContent: 'center',
  },
  altBtnText: { fontSize: 14, fontWeight: '500', color: stitchColors.secondary },
  textArea: {
    borderRadius: 8,
    padding: 16,
    fontSize: 16,
    color: stitchColors.onSurface,
    height: 160,
    backgroundColor: stitchColors.surfaceLowest,
    marginBottom: 20,
    marginHorizontal: 24,
  },
  processingBox: { alignItems: 'center', paddingVertical: 80, gap: 24 },
  processingText: { fontSize: 16, fontWeight: '500', color: stitchColors.onSurfaceVariant },
  transcriptBox: {
    backgroundColor: stitchColors.surfaceLowest,
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    marginHorizontal: 24,
  },
  transcriptLabel: {
    fontSize: 12,
    color: stitchColors.onSurfaceVariant,
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  transcriptText: { fontSize: 16, color: stitchColors.onSurface, lineHeight: 24 },
  fieldCard: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 24,
    backgroundColor: stitchColors.surfaceLowest,
    marginHorizontal: 24,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: stitchColors.surfaceContainer,
    gap: 12,
  },
  fieldRowWarn: { backgroundColor: stitchColors.errorContainer },
  fieldLabel: { fontSize: 12, color: stitchColors.onSurfaceVariant, marginBottom: 4 },
  fieldValue: { fontSize: 16, fontWeight: '600', color: stitchColors.onSurface },
  fieldOk: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: stitchColors.primaryFixed,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldWarn: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: '#ffdad6', alignItems: 'center', justifyContent: 'center',
  },
  photoThumb: { width: 88, height: 88, borderRadius: 12, marginLeft: 24 },
  addPhotoBtn: {
    width: 88, height: 88, borderRadius: 12,
    borderWidth: 2, borderColor: '#c6c6cd', borderStyle: 'dashed',
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#f2f4f6', marginLeft: 24
  },
  successScreen: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    backgroundColor: stitchColors.surface,
  },
  successIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: stitchColors.primaryFixed,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  successTitle: {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 32,
    color: stitchColors.primary,
    marginBottom: 12,
  },
  successSub: { fontSize: 16, color: stitchColors.onSurfaceVariant, textAlign: 'center', lineHeight: 24, marginBottom: 12 },
  successPropertyKind: {
    fontFamily: stitchFonts.manropeSemiBold,
    fontSize: 15,
    color: stitchColors.primary,
  },
  successNote: { fontSize: 12, color: stitchColors.onSurfaceVariant, textAlign: 'center' },
  formScroll: { flex: 1 },
  formScrollInner: { paddingBottom: 40, paddingTop: 8 },
  formHint: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 14,
    lineHeight: 22,
    color: stitchColors.onSecondaryContainer,
    paddingHorizontal: 24,
    marginBottom: 20,
  },
  formSection: {
    fontFamily: stitchFonts.interBold,
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: stitchColors.secondary,
    paddingHorizontal: 24,
    marginTop: 8,
    marginBottom: 12,
  },
  formLabel: {
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 12,
    color: stitchColors.onSurfaceVariant,
    paddingHorizontal: 24,
    marginBottom: 6,
  },
  formInput: {
    marginHorizontal: 24,
    marginBottom: 16,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 8,
    borderBottomWidth: 2,
    borderBottomColor: stitchColors.outlineVariant,
    backgroundColor: stitchColors.surfaceContainerLow,
    fontFamily: stitchFonts.interRegular,
    fontSize: 15,
    color: stitchColors.onSurface,
  },
  formInputMultiline: { minHeight: 100, paddingTop: 12 },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 24,
    marginBottom: 8,
  },
  formChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: stitchColors.outlineVariant,
  },
  formChipActive: {
    backgroundColor: stitchColors.primaryContainer,
    borderColor: stitchColors.primary,
  },
  formChipText: {
    fontFamily: stitchFonts.interMedium,
    fontSize: 13,
    color: stitchColors.onSurfaceVariant,
  },
  formChipTextActive: {
    color: stitchColors.onPrimaryContainer,
    fontWeight: '600',
  },
  stepperBlock: { marginBottom: 16 },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingHorizontal: 24,
  },
  stepperBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: stitchColors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: stitchColors.outlineVariant,
  },
  stepperBtnDisabled: { opacity: 0.35 },
  stepperBtnText: { fontSize: 22, fontWeight: '600', color: stitchColors.primary, lineHeight: 26 },
  stepperValue: {
    minWidth: 48,
    textAlign: 'center',
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 17,
    color: stitchColors.onSurface,
  },
  agentCard: {
    marginHorizontal: 24,
    marginBottom: 20,
    padding: 16,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: stitchColors.outlineVariant,
  },
  agentCardHint: {
    fontSize: 11,
    color: stitchColors.onSurfaceVariant,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  agentCardName: { fontFamily: stitchFonts.manropeBold, fontSize: 17, color: stitchColors.primary },
  agentCardMeta: { fontSize: 14, color: stitchColors.onSurfaceVariant, marginTop: 4 },
  computedHint: {
    fontSize: 13,
    color: stitchColors.secondary,
    paddingHorizontal: 24,
    marginBottom: 12,
    fontStyle: 'italic',
  },
});
