'use client';

import { useState } from 'react';
import { useNavigate } from '@/lib/router';
import { FlaskConical, RotateCcw, WifiOff, X } from 'lucide-react';
import { Ic } from '../ui/Ic';
import { useDemo, type ForceState } from '../mock/demo';
import { modesFor, useStore } from '../mock/store';
import { P, homeFor } from '../routes';
import { modeLabel } from '../shells/WorkspaceLinks';

/** Ba tài khoản mẫu, mỗi tài khoản một vai trò. */
const DEMO_ACCOUNTS: { id: string; label: string }[] = [
  { id: 'acc_ha', label: 'Giáo viên' },
  { id: 'acc_admin', label: 'Quản trị tổ chức' },
  { id: 'acc_minh', label: 'Người học' },
];

/**
 * Bảng điều khiển demo (không thuộc sản phẩm): đổi tài khoản, ép trạng thái đang tải / lỗi / rỗng,
 * giả lập mất kết nối, nhảy tới màn hình, đặt lại dữ liệu mẫu. Gỡ `<DemoDock />` ở app.tsx khi có API thật.
 */
export function DemoDock() {
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const { force, setForce, offline, setOffline, latency, setLatency } =
    useDemo();
  const allAccounts = useStore((s) => s.accounts);
  const accounts = DEMO_ACCOUNTS.flatMap((d) => {
    const acc = allAccounts.find((a) => a.id === d.id);
    return acc ? [{ ...d, acc }] : [];
  });
  const currentId = useStore((s) => s.currentId);
  const current = allAccounts.find((a) => a.id === currentId);
  const switchAccount = useStore((s) => s.switchAccount);
  const resetDemo = useStore((s) => s.resetDemo);
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);

  const go = (to: string) => {
    setOpen(false);
    nav(to);
  };
  const forceBtn = (v: ForceState, label: string) => (
    <button
      key={label}
      type="button"
      className={`chip ${force === v ? 'chip-active' : ''}`}
      aria-pressed={force === v}
      onClick={() => setForce(v)}
    >
      {label}
    </button>
  );
  const section = (t: string) => (
    <div className="cap muted" style={{ marginTop: 10, marginBottom: 4 }}>
      {t}
    </div>
  );
  const link = (label: string, to: string) => (
    <button
      key={label}
      type="button"
      className="btn btn-secondary btn-sm"
      style={{ justifyContent: 'flex-start', width: '100%' }}
      onClick={() => go(to)}
    >
      {label}
    </button>
  );

  return (
    <div className="aq demo-dock">
      {open && (
        <div
          role="dialog"
          aria-label="Bảng điều khiển demo"
          className="card"
          style={{
            width: 300,
            maxHeight: '75vh',
            overflow: 'auto',
            padding: 14,
            marginBottom: 10,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <strong className="h3" style={{ fontSize: 18 }}>
              Bảng demo
            </strong>
            <button
              type="button"
              aria-label="Đóng"
              className="btn btn-ghost btn-icon btn-sm"
              onClick={() => setOpen(false)}
            >
              <Ic i={X} size={16} />
            </button>
          </div>
          <p className="cap muted">
            Dữ liệu mẫu, lưu trong trình duyệt. Mở thêm tab để thử host và khách
            cùng lúc.
          </p>

          {section('Tài khoản đang dùng')}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {accounts.map(({ id, label, acc }) => (
              <button
                key={id}
                type="button"
                className={`chip ${currentId === id ? 'chip-active' : ''}`}
                style={{
                  justifyContent: 'flex-start',
                  height: 'auto',
                  padding: '6px 14px',
                }}
                onClick={() => {
                  switchAccount(id);
                  go(P.enter);
                }}
              >
                <span style={{ textAlign: 'left' }}>
                  {acc.name}
                  <span className="cap muted" style={{ display: 'block' }}>
                    {label}
                  </span>
                </span>
              </button>
            ))}
            {current &&
              modesFor(current)
                .filter((m) => m !== mode)
                .map((m) => (
                  <button
                    key={m}
                    type="button"
                    className="chip"
                    onClick={() => {
                      setMode(m);
                      go(homeFor(m));
                    }}
                  >
                    Đổi sang {modeLabel(m, current).label}
                  </button>
                ))}
          </div>

          {section('Trạng thái hiển thị')}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {forceBtn(null, 'Bình thường')}
            {forceBtn('loading', 'Đang tải')}
            {forceBtn('error', 'Lỗi')}
            {forceBtn('empty', 'Rỗng')}
            <button
              type="button"
              className={`chip ${offline ? 'chip-active' : ''}`}
              aria-pressed={offline}
              onClick={() => setOffline(!offline)}
            >
              <Ic i={WifiOff} size={14} style={{ marginRight: 6 }} />
              Mất kết nối
            </button>
          </div>
          <label className="cap" style={{ display: 'block', marginTop: 10 }}>
            Độ trễ tải: {latency} ms
            <input
              type="range"
              min={0}
              max={2500}
              step={50}
              value={latency}
              onChange={(e) => setLatency(Number(e.target.value))}
              style={{ width: '100%' }}
            />
          </label>

          {section('Đi tới nhanh')}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {link('Trang vào (khách)', P.enter)}
            {link('Khách vào PIN 482 913', P.joinRoom('482913'))}
            {link('Host: sảnh chờ live', P.host('live_demo'))}
            {link('Live lớp PIN 705 281 (Người học)', P.classLive)}
            {link('Báo cáo live đã kết thúc', P.report('live_end'))}
            {link('Email: lời mời', P.email('invitation'))}
          </div>

          <button
            type="button"
            className="btn btn-danger btn-sm btn-full"
            style={{ marginTop: 14 }}
            onClick={() => {
              resetDemo();
              setForce(null);
              setOffline(false);
              go(P.enter);
            }}
          >
            <Ic i={RotateCcw} size={16} />
            Đặt lại dữ liệu mẫu
          </button>
        </div>
      )}
      <button
        type="button"
        className="btn btn-purple btn-sm"
        aria-label="Bảng demo"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Ic i={FlaskConical} size={16} />
        <span className="demo-dock-label">Demo</span>
      </button>
    </div>
  );
}
