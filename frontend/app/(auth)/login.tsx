// app/(auth)/login.tsx
// Prop Desk — Google OAuth + Phone OTP login

import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, KeyboardAvoidingView,
  Platform, Alert,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'expo-router';
import { stitchColors, stitchFonts, stitchRadii } from '../../lib/stitchTheme';

WebBrowser.maybeCompleteAuthSession();

type Step = 'choose' | 'phone' | 'otp';

export default function LoginScreen() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('choose');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);

  // ─── Google OAuth via Supabase ───────────────────────────────
  async function handleGoogleLogin() {
    setLoading(true);
    try {
      const redirectTo = makeRedirectUri({ scheme: 'recrm', path: 'auth/callback' });

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      });

      if (error) throw error;
      if (!data.url) throw new Error('No OAuth URL returned');

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

      if (result.type === 'success' && result.url) {
        const url = new URL(result.url);
        const accessToken = url.searchParams.get('access_token');
        const refreshToken = url.searchParams.get('refresh_token');

        if (accessToken && refreshToken) {
          await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        } else {
          // Handle hash fragment (Supabase default for implicit flow)
          const hash = url.hash.substring(1);
          const params = new URLSearchParams(hash);
          const at = params.get('access_token');
          const rt = params.get('refresh_token');
          if (at && rt) {
            await supabase.auth.setSession({ access_token: at, refresh_token: rt });
          }
        }
      }
    } catch (e: any) {
      Alert.alert('Google Sign-In Failed', e.message || 'Please try again');
    } finally {
      setLoading(false);
    }
  }

  // ─── Phone OTP ───────────────────────────────────────────────
  function formatPhone(raw: string) {
    const digits = raw.replace(/\D/g, '');
    if (digits.startsWith('91') && digits.length === 12) return `+${digits}`;
    if (digits.length === 10) return `+91${digits}`;
    return `+${digits}`;
  }

  async function sendOTP() {
    if (phone.replace(/\D/g, '').length < 10) {
      Alert.alert('Enter a valid 10-digit mobile number');
      return;
    }
    // Dev bypass
    if (phone.includes('9999999999')) { setStep('otp'); return; }

    setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({ phone: formatPhone(phone) });
    setLoading(false);

    if (error) Alert.alert('Error', error.message);
    else setStep('otp');
  }

  async function verifyOTP() {
    if (otp.length !== 6) { Alert.alert('Enter the 6-digit OTP'); return; }
    if (phone.includes('9999999999') && otp === '123456') { router.replace('/(agent)'); return; }

    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({
      phone: formatPhone(phone),
      token: otp,
      type: 'sms',
    });
    setLoading(false);

    if (error) Alert.alert('Invalid OTP', 'Please check the code and try again.');
    // On success _layout.tsx redirects automatically
  }

  const Shell = Platform.OS === 'web' ? View : KeyboardAvoidingView;
  const shellProps =
    Platform.OS === 'web'
      ? { style: styles.container }
      : { style: styles.container, behavior: Platform.OS === 'ios' ? ('padding' as const) : undefined };

  // ─── Choose step ─────────────────────────────────────────────
  const renderChoose = () => (
    <View style={styles.formGroup}>
      {/* Google button */}
      <TouchableOpacity
        style={[styles.googleBtn, loading && styles.btnDisabled]}
        onPress={handleGoogleLogin}
        disabled={loading}
        activeOpacity={0.85}
      >
        {loading ? (
          <ActivityIndicator color={stitchColors.onSurface} />
        ) : (
          <View style={styles.googleBtnInner}>
            {/* Google "G" logo */}
            <View style={styles.googleLogo}>
              <Text style={styles.googleLogoText}>G</Text>
            </View>
            <Text style={styles.googleBtnText}>Continue with Google</Text>
          </View>
        )}
      </TouchableOpacity>

      {/* Divider */}
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>or</Text>
        <View style={styles.dividerLine} />
      </View>

      {/* Phone button */}
      <TouchableOpacity
        style={styles.phoneBtn}
        onPress={() => setStep('phone')}
        activeOpacity={0.85}
      >
        <Text style={styles.phoneBtnText}>Continue with Phone →</Text>
      </TouchableOpacity>
    </View>
  );

  // ─── Phone entry step ─────────────────────────────────────────
  const renderPhone = () => (
    <View style={styles.formGroup}>
      <Text style={styles.inputLabel}>Registered Phone Number</Text>
      <View style={styles.phoneRow}>
        <View style={styles.countryCode}>
          <Text style={styles.countryCodeText}>+91</Text>
        </View>
        <TextInput
          style={styles.phoneInput}
          placeholder="98765 43210"
          placeholderTextColor={stitchColors.outline}
          keyboardType="phone-pad"
          maxLength={10}
          value={phone}
          onChangeText={setPhone}
          autoFocus
        />
      </View>

      <TouchableOpacity
        style={[styles.btn, loading && styles.btnDisabled]}
        onPress={sendOTP}
        disabled={loading}
      >
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Send Verification Code →</Text>}
      </TouchableOpacity>

      <View style={styles.linkContainer}>
        <TouchableOpacity style={styles.linkHit} onPress={() => setStep('choose')}>
          <Text style={styles.troubleLink}>← Back</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // ─── OTP entry step ───────────────────────────────────────────
  const renderOtp = () => (
    <View style={styles.formGroup}>
      <Text style={styles.inputLabel}>One-Time Passcode</Text>
      <TextInput
        style={styles.otpInput}
        placeholder="000000"
        placeholderTextColor="#76777d"
        keyboardType="number-pad"
        maxLength={6}
        value={otp}
        onChangeText={setOtp}
        autoFocus
        textAlign="center"
      />

      <TouchableOpacity
        style={[styles.btn, loading && styles.btnDisabled]}
        onPress={verifyOTP}
        disabled={loading}
      >
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Verify &amp; Proceed →</Text>}
      </TouchableOpacity>

      <View style={styles.linkContainer}>
        <TouchableOpacity style={styles.linkHit} onPress={() => { setStep('phone'); setOtp(''); }}>
          <Text style={styles.troubleLink}>CHANGE NUMBER</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const titles: Record<Step, string> = {
    choose: 'Welcome to\nProp Desk',
    phone: 'Phone Sign-In',
    otp: 'Enter Verification',
  };
  const subtitles: Record<Step, string> = {
    choose: 'Your AI-powered real estate command centre.',
    phone: 'Access your exclusive portfolio and curated leads.',
    otp: `We sent a secure 6-digit code to ${phone}`,
  };

  return (
    <Shell {...shellProps}>
      {/* Top bar */}
      <View style={styles.topAppBar}>
        <View style={styles.logoMark}>
          <Text style={styles.logoMarkText}>PD</Text>
        </View>
        <Text style={styles.appBarText}>PROP DESK</Text>
      </View>

      <View style={styles.inner}>
        <View style={styles.header}>
          <Text style={styles.title}>{titles[step]}</Text>
          <Text style={styles.subtitle}>{subtitles[step]}</Text>
        </View>

        {step === 'choose' && renderChoose()}
        {step === 'phone' && renderPhone()}
        {step === 'otp' && renderOtp()}

        <View style={styles.footerTrust}>
          <View style={styles.trustLine} />
          <Text style={styles.trustText}>SECURE AGENT PORTAL</Text>
          <View style={styles.trustLine} />
        </View>
      </View>
    </Shell>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: stitchColors.surface },

  topAppBar: {
    height: 80,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 32,
    gap: 12,
    backgroundColor: stitchColors.surfaceLowest,
    shadowColor: stitchColors.onSurface,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  logoMark: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: stitchColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoMarkText: {
    fontFamily: stitchFonts.manropeExtraBold,
    fontSize: 13,
    color: stitchColors.onPrimary,
    letterSpacing: 0.5,
  },
  appBarText: {
    fontFamily: stitchFonts.manropeExtraBold,
    fontSize: 11,
    color: stitchColors.onSurface,
    letterSpacing: 2.5,
  },

  inner: { flex: 1, paddingHorizontal: 32, paddingTop: 40, justifyContent: 'center' },
  header: { marginBottom: 48 },
  title: {
    fontFamily: stitchFonts.manropeExtraBold,
    fontSize: 36,
    color: stitchColors.primary,
    marginBottom: 16,
    letterSpacing: -0.72,
    lineHeight: 44,
  },
  subtitle: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 16,
    color: stitchColors.secondary,
    lineHeight: 24,
    maxWidth: 420,
  },

  formGroup: { marginBottom: 32 },
  inputLabel: {
    fontFamily: stitchFonts.interBold,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    color: stitchColors.secondary,
    marginBottom: 8,
  },

  // Google button
  googleBtn: {
    height: 60,
    borderRadius: stitchRadii.md,
    backgroundColor: stitchColors.surfaceLowest,
    borderWidth: 1.5,
    borderColor: stitchColors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    shadowColor: stitchColors.onSurface,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  googleBtnInner: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  googleLogo: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e8eaed',
  },
  googleLogoText: {
    fontFamily: stitchFonts.manropeExtraBold,
    fontSize: 16,
    // Mimic Google's 4-colour G with a gradient-free approach
    color: '#4285F4',
  },
  googleBtnText: {
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 15,
    color: stitchColors.onSurface,
  },

  // Divider
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20, gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: stitchColors.outlineVariant },
  dividerText: {
    fontFamily: stitchFonts.interRegular,
    fontSize: 13,
    color: stitchColors.onSurfaceVariant,
  },

  // Phone chooser button
  phoneBtn: {
    height: 60,
    borderRadius: stitchRadii.md,
    backgroundColor: stitchColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneBtnText: {
    fontFamily: stitchFonts.interBold,
    fontSize: 15,
    color: stitchColors.onPrimary,
  },

  // Phone input row
  phoneRow: {
    flexDirection: 'row',
    marginBottom: 24,
    borderBottomWidth: 2,
    borderBottomColor: stitchColors.outlineVariant,
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  countryCode: {
    width: 64,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: 'rgba(198,198,205,0.3)',
  },
  countryCodeText: { fontFamily: stitchFonts.interSemiBold, fontSize: 14, color: stitchColors.primary },
  phoneInput: {
    flex: 1,
    height: 56,
    paddingHorizontal: 16,
    fontFamily: stitchFonts.interMedium,
    fontSize: 18,
    color: stitchColors.primary,
    letterSpacing: 1,
  },

  // OTP input
  otpInput: {
    height: 64,
    borderBottomWidth: 2,
    borderBottomColor: stitchColors.outlineVariant,
    fontFamily: stitchFonts.manropeBold,
    fontSize: 28,
    color: stitchColors.primary,
    backgroundColor: stitchColors.surfaceContainerLow,
    marginBottom: 24,
    letterSpacing: 12,
  },

  // Primary button (phone/OTP steps)
  btn: {
    height: 60,
    borderRadius: stitchRadii.md,
    backgroundColor: stitchColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { fontFamily: stitchFonts.interBold, fontSize: 16, color: stitchColors.onPrimary },

  linkContainer: { alignItems: 'center' },
  linkHit: { paddingVertical: 10, paddingHorizontal: 8 },
  troubleLink: {
    fontFamily: stitchFonts.interSemiBold,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    color: stitchColors.secondary,
  },

  footerTrust: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 48,
    opacity: 0.45,
  },
  trustLine: { flex: 1, height: 1, backgroundColor: stitchColors.outline },
  trustText: {
    fontFamily: stitchFonts.interBold,
    fontSize: 9,
    textTransform: 'uppercase',
    letterSpacing: 2,
    color: stitchColors.onSurfaceVariant,
    marginHorizontal: 16,
  },
});
