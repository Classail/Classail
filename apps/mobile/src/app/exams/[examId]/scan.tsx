import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Accelerometer } from 'expo-sensors';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, StateView } from '../../../components/ui';
import {
  ISSUE_LABEL,
  essayPageSummary,
  sheetSummary,
} from '../../../scan/labels';
import {
  IMAGE_TOO_LARGE_MESSAGE,
  imageTooLarge,
  pickPictureSize,
  readImageBytes,
} from '../../../scan/image-limits';
import { useScanQueue } from '../../../scan/queue-context';
import {
  motionSpread,
  nextAutoState,
  type AutoState,
  type MotionSample,
} from '../../../scan/steady';
import { colors, radius, space } from '../../../theme';

// Màn quét phiếu trắc nghiệm hàng loạt (F27, BRD v0.9 RB-72, RB-73). Chụp xong là vào hàng đợi trên máy rồi tải lên;
// không chờ máy chủ nên chụp được liên tục, kết quả từng phiếu hiện ở thẻ dưới cùng khi có. `kind=essay`: chụp từng
// trang phiếu tự luận bằng camera thường khi máy không có trình quét tài liệu (F30, RB-76).

export default function ScanScreen() {
  const { examId, title, kind } = useLocalSearchParams<{
    examId: string;
    title?: string;
    kind?: string;
  }>();
  const essay = kind === 'essay';
  const [permission, requestPermission] = useCameraPermissions();
  const { queue, items, online, outcomes } = useScanQueue();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [shotCount, setShotCount] = useState(0);
  const [flash, setFlash] = useState(false);
  /** Cỡ ảnh chọn cho camera (cạnh dài không quá 2048): máy 48 MP chụp mặc định quá 10 MB, máy chủ từ chối. */
  const [pictureSize, setPictureSize] = useState<string | undefined>();
  /** Lời nhắc tại chỗ (ảnh quá lớn), hiện thay cho kết quả gần nhất. */
  const [warning, setWarning] = useState<string | null>(null);
  const samples = useRef<MotionSample[]>([]);
  const autoState = useRef<AutoState>('armed');
  const lastShotAt = useRef(0);

  const capture = useCallback(async () => {
    if (!camera.current || !ready || busy) return;
    setBusy(true);
    try {
      const photo = await camera.current.takePictureAsync({
        quality: 0.8,
        shutterSound: false,
      });
      lastShotAt.current = Date.now();
      setFlash(true);
      setTimeout(() => setFlash(false), 150);
      // Ảnh quá 10 MB thì máy chủ từ chối (413): báo chụp lại thay vì đưa vào hàng đợi rồi bị bỏ.
      if (imageTooLarge(await readImageBytes(photo.uri))) {
        setWarning(IMAGE_TOO_LARGE_MESSAGE);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }
      setWarning(null);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await queue.enqueue(examId, photo.uri, essay ? 'essay' : 'paper');
      setShotCount((n) => n + 1);
      // kick chứ không process: ảnh lỗi mới được tự thử lại theo lịch.
      void queue.kick();
    } finally {
      setBusy(false);
    }
  }, [busy, essay, examId, queue, ready]);

  // Tự chụp khi máy đứng yên (RB-72): theo dõi gia tốc kế 20 lần mỗi giây.
  useEffect(() => {
    if (!auto || !ready) return;
    Accelerometer.setUpdateInterval(50);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const now = Date.now();
      samples.current = [
        ...samples.current.filter((s) => s.t > now - 1500),
        { x, y, z, t: now },
      ];
      const step = nextAutoState(
        autoState.current,
        motionSpread(samples.current),
        now,
        lastShotAt.current,
      );
      autoState.current = step.state;
      if (step.shoot) void capture();
    });
    return () => sub.remove();
  }, [auto, ready, capture]);

  if (!permission) return <StateView kind="loading" title="Đang mở camera…" />;
  if (!permission.granted)
    return (
      <StateView
        kind="info"
        title="Cần quyền dùng camera"
        text="Classail dùng camera để chụp phiếu trả lời. Ảnh chỉ gửi tới máy chủ của trường để chấm."
        actionLabel={permission.canAskAgain ? 'Cho phép camera' : 'Mở Cài đặt'}
        onAction={() =>
          permission.canAskAgain
            ? void requestPermission()
            : void Linking.openSettings()
        }
      />
    );

  const waiting = items.filter((i) => i.examId === examId).length;
  const last = outcomes.find((o) => o.examId === examId);

  const onCameraReady = () => {
    setReady(true);
    void camera.current
      ?.getAvailablePictureSizesAsync()
      .then((sizes) => setPictureSize(pickPictureSize(sizes)))
      .catch(() => undefined);
  };

  return (
    <View style={styles.root}>
      <Stack.Screen
        options={{
          title: title ?? (essay ? 'Chụp trang tự luận' : 'Quét phiếu'),
          headerShown: false,
        }}
      />
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        animateShutter={false}
        pictureSize={pictureSize}
        onCameraReady={onCameraReady}
      />
      {flash ? <View style={[StyleSheet.absoluteFill, styles.flash]} /> : null}
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Text style={styles.topText} numberOfLines={1}>
            {title ?? 'Quét phiếu'}
          </Text>
          <Text style={styles.topText}>
            Đã chụp {shotCount}
            {waiting ? ` · chờ tải ${waiting}` : ''}
          </Text>
          {!online ? (
            <Text style={styles.offline}>
              Mất mạng: ảnh được giữ trên máy, tự gửi khi có mạng
            </Text>
          ) : null}
        </View>

        {/* Khung A4 và bốn ô góc: đặt bốn mốc đen của phiếu vào bốn góc. */}
        <View
          style={styles.guide}
          pointerEvents="none"
          accessibilityElementsHidden
        >
          {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
            <View key={c} style={[styles.corner, styles[c]]} />
          ))}
          <Text style={styles.hint}>
            Đặt bốn mốc đen vào bốn góc khung, giữ máy yên
          </Text>
        </View>

        <View style={styles.bottom}>
          {warning ? (
            <View style={styles.result} accessibilityLiveRegion="polite">
              <Text style={styles.resultText}>{warning}</Text>
            </View>
          ) : last ? (
            <View
              style={[
                styles.result,
                ((last.kind === 'uploaded' &&
                  last.sheet.status === 'CONFIRMED') ||
                  (last.kind === 'essay-uploaded' &&
                    last.page.status === 'MATCHED')) &&
                  styles.resultOk,
              ]}
              accessibilityLiveRegion="polite"
            >
              <Text style={styles.resultText}>
                {last.kind === 'essay-uploaded'
                  ? essayPageSummary(last.page)
                  : last.kind === 'uploaded'
                    ? last.sheet.status === 'CONFIRMED'
                      ? `Đã chấm: ${sheetSummary(last.sheet)}`
                      : `Cần xem lại: ${last.sheet.issues.map((i) => ISSUE_LABEL[i]).join(', ')}`
                    : last.kind === 'dropped'
                      ? last.message
                      : 'Một ảnh quá 7 ngày chưa gửi được đã bị xoá.'}
              </Text>
            </View>
          ) : null}
          <View style={styles.controls}>
            <View style={styles.autoRow}>
              <Switch
                value={auto}
                onValueChange={setAuto}
                accessibilityLabel="Tự chụp khi máy đứng yên"
                trackColor={{ true: colors.face, false: '#555' }}
              />
              <Text style={styles.autoText}>Tự chụp</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Chụp phiếu"
              disabled={!ready || busy}
              onPress={() => void capture()}
              style={({ pressed }) => [
                styles.shutter,
                (pressed || busy) && { opacity: 0.6 },
              ]}
            >
              <View style={styles.shutterInner} />
            </Pressable>
            <View style={{ width: 88 }} />
          </View>
          {!ready ? (
            <Button
              label="Đang mở camera…"
              onPress={() => undefined}
              disabled
            />
          ) : null}
        </View>
      </SafeAreaView>
    </View>
  );
}

const CORNER = 44;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  flash: { backgroundColor: 'rgba(255,255,255,0.6)' },
  overlay: { flex: 1, justifyContent: 'space-between' },
  topBar: { padding: space.lg, gap: 4, backgroundColor: 'rgba(12,12,20,0.55)' },
  topText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  offline: { color: colors.face, fontSize: 13 },
  guide: {
    flex: 1,
    marginHorizontal: space.xl,
    marginVertical: space.lg,
    aspectRatio: 210 / 297,
    alignSelf: 'center',
    justifyContent: 'center',
  },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderColor: colors.face,
    borderWidth: 4,
  },
  tl: {
    top: 0,
    left: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderTopLeftRadius: 10,
  },
  tr: {
    top: 0,
    right: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
    borderTopRightRadius: 10,
  },
  bl: {
    bottom: 0,
    left: 0,
    borderRightWidth: 0,
    borderTopWidth: 0,
    borderBottomLeftRadius: 10,
  },
  br: {
    bottom: 0,
    right: 0,
    borderLeftWidth: 0,
    borderTopWidth: 0,
    borderBottomRightRadius: 10,
  },
  hint: {
    color: '#fff',
    textAlign: 'center',
    fontSize: 14,
    backgroundColor: 'rgba(12,12,20,0.45)',
    padding: space.sm,
    borderRadius: radius.sm,
    alignSelf: 'center',
  },
  bottom: {
    padding: space.lg,
    gap: space.md,
    backgroundColor: 'rgba(12,12,20,0.55)',
  },
  result: {
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,184,46,0.2)',
  },
  resultOk: { backgroundColor: 'rgba(140,245,168,0.2)' },
  resultText: { color: '#fff', fontSize: 15 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  autoRow: { width: 88, alignItems: 'center', gap: 4 },
  autoText: { color: '#fff', fontSize: 13 },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.face,
  },
});
