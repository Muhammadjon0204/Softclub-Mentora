import { Image } from 'expo-image';
import { Eye, EyeOff } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View, type TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Space } from '@/constants/theme';
import { ApiError, requestPasswordReset } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useAppColorScheme, useColors } from '@/lib/useColors';
import { useKeyboardVisible } from '@/lib/useKeyboardVisible';
import { Button, Chips } from '@/ui/kit';
import { Field, PrimaryButton } from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';

export default function SignInScreen(): JSX.Element {
  const c = useColors();
  const scheme = useAppColorScheme();
  const { t } = useT();
  const { state, signIn } = useSession();
  const keyboard = useKeyboardVisible();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [recover, setRecover] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noticeSeen, setNoticeSeen] = useState(false);

  const notice = state.status === 'signedOut' && !noticeSeen ? state.notice : null;
  const message = error ?? (notice ? t(notice) : null);
  const canSubmit = email.trim().length > 3 && password.length > 0;

  /** A message about the last attempt must not sit over what is being typed now. */
  function typed(set: (value: string) => void) {
    return (value: string) => {
      set(value);
      setError(null);
      setNoticeSeen(true);
    };
  }

  async function submit(): Promise<void> {
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'INVALID_CREDENTIALS') setError(t('Неверный email или пароль.'));
      else if (e instanceof ApiError && e.code === 'RATE_LIMIT_EXCEEDED') setError(t('Слишком много попыток. Подождите минуту.'));
      else setError(e instanceof Error ? t(e.message) : t('Не удалось войти. Попробуйте ещё раз.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
      {/* Android windows do not resize for the keyboard any more (edge-to-edge), so both platforms pad. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView
          contentContainerStyle={[styles.container, keyboard && styles.containerWithKeyboard]}
          keyboardShouldPersistTaps="handled"
        >
          <Image
            source={scheme === 'dark' ? require('@/assets/brand/logo-dark.png') : require('@/assets/brand/logo-light.png')}
            style={styles.logo}
            contentFit="contain"
            accessibilityLabel="RAVAND"
          />
          <View style={{ gap: Space.xs }}>
            <Text style={[styles.title, { color: c.text }]}>{t('Вход в RAVAND')}</Text>
            {!keyboard ? (
              <Text style={[styles.subtitle, { color: c.textMuted }]}>{t('Тот же email и пароль, что на сайте RAVAND.')}</Text>
            ) : null}
          </View>

          {message ? (
            <View style={[styles.alert, { backgroundColor: c.dangerSoft }]} accessibilityLiveRegion="polite">
              <Text style={{ color: c.danger, fontSize: 14, lineHeight: 20 }}>{message}</Text>
            </View>
          ) : null}

          <View style={{ gap: Space.lg }}>
            <Field
              label="Email"
              value={email}
              onChangeText={typed(setEmail)}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              textContentType="username"
              placeholder="name@company.com"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordRef.current?.focus()}
            />
            <Field
              label={t('Пароль')}
              inputRef={passwordRef}
              value={password}
              onChangeText={typed(setPassword)}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => void submit()}
              trailing={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t(showPassword ? 'Скрыть пароль' : 'Показать пароль')}
                  onPress={() => setShowPassword((v) => !v)}
                  style={({ pressed }) => [styles.reveal, { opacity: pressed ? 0.65 : 1 }]}
                >
                  {showPassword ? <EyeOff size={20} color={c.brand} /> : <Eye size={20} color={c.brand} />}
                </Pressable>
              }
            />
          </View>

          <PrimaryButton label={t('Войти')} onPress={() => void submit()} loading={busy} disabled={!canSubmit} />
          <Button kind="secondary" label={t('Забыли пароль?')} disabled={busy} onPress={() => setRecover(true)} />
        </ScrollView>
      </KeyboardAvoidingView>
      {recover ? <RecoverPassword email={email} onClose={() => setRecover(false)} /> : null}
    </SafeAreaView>
  );
}

function RecoverPassword({ email, onClose }: { email: string; onClose: () => void }): JSX.Element {
  const { t } = useT();
  const c = useColors();
  const [address, setAddress] = useState(email);
  const [channel, setChannel] = useState<'email' | 'telegram'>('email');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.trim());
  async function submit(): Promise<void> {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(address.trim(), channel);
      setSent(true);
    } catch (failure) {
      setError(failure instanceof Error ? t(failure.message) : t('Не удалось отправить'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open onClose={busy ? () => undefined : onClose} title={t('Восстановление пароля')}>
      {sent ? (
        <>
          <Text style={{ color: c.text, lineHeight: 22 }}>{t(channel === 'email'
            ? 'Если такой email зарегистрирован, на него отправлена ссылка для сброса пароля.'
            : 'Если такой email зарегистрирован, ссылка для сброса пароля отправлена в Telegram. Если Telegram не привязан к аккаунту — она придёт на почту.')}</Text>
          <Button label={t('Вернуться ко входу')} onPress={onClose} />
        </>
      ) : (
        <>
          <Field label="Email" value={address} onChangeText={setAddress} keyboardType="email-address" autoCapitalize="none" autoComplete="email" editable={!busy} />
          <Text style={{ color: c.textSecondary }}>{t('Куда отправить ссылку')}</Text>
          <Chips value={channel} options={[{ value: 'email', label: t('На почту') }, { value: 'telegram', label: t('В Telegram') }]} onChange={(value) => { if (!busy) setChannel(value); }} />
          {error ? <Text accessibilityLiveRegion="polite" style={{ color: c.danger }}>{error}</Text> : null}
          <Button label={t('Отправить ссылку')} loading={busy} disabled={!valid} onPress={() => void submit()} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: Space.xl, gap: Space.xl, maxWidth: 480, width: '100%', alignSelf: 'center' },
  // With the keyboard up the form starts at the top, so both fields and the button stay on screen.
  containerWithKeyboard: { justifyContent: 'flex-start', paddingVertical: Space.md, gap: Space.lg },
  logo: { width: 168, height: 40 },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 15, lineHeight: 21 },
  alert: { borderRadius: 10, padding: Space.md },
  reveal: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
