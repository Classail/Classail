import { randomUUID } from 'expo-crypto';
import * as Network from 'expo-network';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { fileQueueStore } from './file-queue-store';
import {
  expiringSoon,
  UploadQueue,
  type QueueItem,
  type ScanOutcome,
} from './queue';
import { uploadQueuedSheet } from './upload';

interface QueueValue {
  queue: UploadQueue;
  items: QueueItem[];
  online: boolean;
  /** Kết quả mới nhất trước (tối đa 50), để màn quét và màn bài hiện ngay. */
  outcomes: ScanOutcome[];
  /** Ảnh sẽ bị xoá trong 24 giờ tới nếu chưa tải được. */
  expiring: QueueItem[];
}

const QueueContext = createContext<QueueValue | null>(null);

export function ScanQueueProvider({ children }: { children: ReactNode }) {
  const queue = useMemo(
    () =>
      new UploadQueue(
        fileQueueStore,
        uploadQueuedSheet,
        () => new Date(),
        randomUUID,
      ),
    [],
  );
  const [items, setItems] = useState<QueueItem[]>([]);
  const [online, setOnline] = useState(true);
  const [outcomes, setOutcomes] = useState<ScanOutcome[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;

    // Chạy hàng đợi rồi hẹn lần chạy kế tiếp theo ảnh đến hạn thử lại sớm nhất.
    const kick = () => {
      if (timer.current) clearTimeout(timer.current);
      void queue.process().finally(() => {
        if (!active) return;
        const wait = queue.nextWakeMs();
        if (wait !== null)
          timer.current = setTimeout(kick, Math.max(wait, 1000));
      });
    };

    const offItems = queue.subscribe(setItems);
    const offOutcome = queue.onOutcome((o) =>
      setOutcomes((prev) => [o, ...prev].slice(0, 50)),
    );
    void queue.load().then(() => {
      if (!active) return;
      setItems(queue.snapshot());
      kick();
    });

    const netSub = Network.addNetworkStateListener((state) => {
      const isOnline =
        Boolean(state.isConnected) && state.isInternetReachable !== false;
      setOnline(isOnline);
      if (isOnline) kick();
    });
    void Network.getNetworkStateAsync().then((state) => {
      if (active)
        setOnline(
          Boolean(state.isConnected) && state.isInternetReachable !== false,
        );
    });
    const appSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') kick();
    });

    return () => {
      active = false;
      if (timer.current) clearTimeout(timer.current);
      offItems();
      offOutcome();
      netSub.remove();
      appSub.remove();
    };
  }, [queue]);

  const value = useMemo(
    () => ({
      queue,
      items,
      online,
      outcomes,
      expiring: expiringSoon(items, new Date()),
    }),
    [queue, items, online, outcomes],
  );
  return (
    <QueueContext.Provider value={value}>{children}</QueueContext.Provider>
  );
}

export function useScanQueue(): QueueValue {
  const value = useContext(QueueContext);
  if (!value) throw new Error('useScanQueue phải nằm trong ScanQueueProvider');
  return value;
}
