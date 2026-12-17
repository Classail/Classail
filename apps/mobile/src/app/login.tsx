import { Redirect } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, TextField, text } from '../components/ui';
import { useSession } from '../lib/session';
import { colors, space } from '../theme';

export default function LoginScreen() {
  const { status, notice, signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'signedIn') return <Redirect href="/" />;

  const submit = async () => {
    if (!email.trim() || !password) {
      setError('Nhập email và mật khẩu.');
      return;
    }
    setBusy(true);
    setError(await signIn(email, password));
    setBusy(false);
  };

  const message = error ?? notice;

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brand}>
            <View style={styles.blob} accessibilityElementsHidden />
            <Text style={text.h1}>Classail Giảng viên</Text>
            <Text style={text.muted}>
              Chấm bài kiểm tra trên giấy bằng điện thoại.
            </Text>
          </View>
          <Card>
            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              placeholder="ten@hcmus.edu.vn"
            />
            <TextField
              label="Mật khẩu"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              textContentType="password"
              onSubmitEditing={submit}
            />
            {message ? (
              <Text style={styles.error} accessibilityLiveRegion="assertive">
                {message}
              </Text>
            ) : null}
            <Button label="Đăng nhập" onPress={submit} loading={busy} />
          </Card>
          <Text style={[text.muted, styles.hint]}>
            Dùng tài khoản Classail có vai trò Giảng viên. Quên mật khẩu thì đặt
            lại trên trang web.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: {
    padding: space.xl,
    gap: space.xl,
    flexGrow: 1,
    justifyContent: 'center',
  },
  brand: { gap: space.sm },
  blob: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.face,
    marginBottom: space.sm,
  },
  error: { color: colors.danger, fontSize: 14, fontWeight: '500' },
  hint: { textAlign: 'center' },
});
