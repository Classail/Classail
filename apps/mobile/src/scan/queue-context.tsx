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
import { useSession } from '../lib/session';
import { fileQueueStore } from './file-queue-store';
import {
  expiringSoon,
  UploadQueue,
  type QueueItem,
  type ScanOutcome,
} from './queue';
import { uploadQueued } from './upload';

interface QueueValue {
  queue: UploadQueue;
  /** Ảnh chờ gửi của tài khoản đang đăng nhập. */
  items: QueueItem[];
  online: boolean;
  /** Kết quả mới nhất trước (tối đa 50), để màn quét và màn bài hiện ngay. */
  outcomes: ScanOutcome[];
  /** Ảnh sẽ bị xoá trong 24 giờ tới nếu chưa tải được. */
  expiring: QueueItem[];
}

const QueueContext = createContext<QueueValue | null>(null);

export function ScanQueueProvider({ children }: { children: ReactNode }) {
  const { me } = useSession();
  const accountId = me?.id ?? null;
  const queue = useMemo(
    () =>
      new UploadQueue(
        fileQueueStore,
        uploadQueued,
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

  // Chỉ gửi ảnh của tài khoản đang đăng nhập (SCRUM-183); đổi tài khoản thì chạy lại hàng đợi.
  useEffect(() => {
    queue.setAccount(accountId);
    if (accountId) void queue.process();
  }, [queue, accountId]);

  const value = useMemo(() => {
    const mine = items.filter((i) => queue.ownedByCurrent(i));
    return {
      queue,
      items: mine,
      online,
      outcomes,
      expiring: expiringSoon(mine, new Date()),
    };
    // accountId đổi thì lọc lại dù danh sách ảnh không đổi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, items, online, outcomes, accountId]);
  return (
    <QueueContext.Provider value={value}>{children}</QueueContext.Provider>
  );
}

export function useScanQueue(): QueueValue {
  const value = useContext(QueueContext);
  if (!value) throw new Error('useScanQueue phải nằm trong ScanQueueProvider');
  return value;
}
