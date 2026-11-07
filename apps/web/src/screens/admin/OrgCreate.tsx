'use client';

import { useState } from 'react';
import { useNavigate } from '@/lib/router';
import { CircleCheck } from 'lucide-react';
import { TeacherShell } from '../../shells';
import { Badge, Button, Card, Ic, Notice, TextField, toast } from '../../ui';
import { usedAsRegular, useMe, useStore } from '../../mock/store';
import { P } from '../../routes';

const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

const PERKS = [
  'Mời hoặc tạo tài khoản cho giảng viên, người học và quản trị',
  'Tài khoản này thành tài khoản quản trị riêng, chỉ quản lý thành viên',
  'Giảng viên, người học vẫn dùng đủ tính năng như tài khoản thường',
];

/** A-01 Đăng ký tổ chức Enterprise: giá và số thành viên là dữ liệu mẫu, không có thanh toán. */
export function OrgCreatePage() {
  const me = useMe();
  const nav = useNavigate();
  const createOrg = useStore((s) => s.createOrg);
  // RB-44: tài khoản đã dạy hoặc học không thành tài khoản quản trị.
  const blocked = useStore((s) => !!me && usedAsRegular(s, me));
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [errors, setErrors] = useState<{ name?: string; domain?: string }>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Nhập tên trường hoặc tổ chức.';
    if (domain.trim() && !DOMAIN_RE.test(domain.trim()))
      next.domain = 'Tên miền chưa đúng, ví dụ hcmus.edu.vn.';
    setErrors(next);
    if (next.name || next.domain) return;
    if (!createOrg(name, domain.trim().toLowerCase())) return;
    toast('Đã tạo tổ chức');
    nav(P.orgMembers);
  };

  return (
    <TeacherShell
      role="admin"
      active="Thành viên"
      title="Đăng ký tổ chức"
      sub="Dành cho người đại diện trường hoặc tổ chức"
    >
      <form
        onSubmit={submit}
        noValidate
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 24,
          alignItems: 'flex-start',
          maxWidth: 1000,
        }}
      >
        <Card
          style={{
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
            flex: '1 1 380px',
            minWidth: 0,
          }}
        >
          <TextField
            label="Tên trường / tổ chức"
            placeholder="Ví dụ: Trường Đại học Khoa học Tự nhiên, ĐHQG TP.HCM"
            value={name}
            error={errors.name}
            onChange={(e) => setName(e.target.value)}
          />
          <TextField
            label="Tên miền email (tuỳ chọn)"
            placeholder="hcmus.edu.vn"
            value={domain}
            error={errors.domain}
            hint="Thành viên có email thuộc tên miền này được gợi ý tự động khi mời."
            onChange={(e) => setDomain(e.target.value)}
          />
          <TextField
            label="Người đại diện"
            readOnly
            value={me ? `${me.name} · ${me.email}` : ''}
            hint="Tài khoản đang đăng nhập thành tài khoản quản trị riêng: chỉ quản lý thành viên, không soạn quiz hay dạy nữa."
          />
          {blocked && (
            <Notice tone="warning" title="Cần một tài khoản quản trị riêng">
              Tài khoản này đang dùng để dạy hoặc học nên không đăng ký tổ chức
              được. Đăng xuất, đăng ký tài khoản mới bằng email khác rồi quay
              lại trang này.
            </Notice>
          )}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <Button variant="ghost" to={P.quizzes}>
              Huỷ
            </Button>
            <Button type="submit" disabled={blocked}>
              Tạo tổ chức
            </Button>
          </div>
        </Card>

        <div style={{ flex: '0 1 360px', minWidth: 280 }}>
          <div
            className="card"
            style={{
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              background: 'var(--primary-bg)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span className="h3">Gói Enterprise</span>
              <Badge bg="#FFFFFF">Đã chọn</Badge>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span
                className="display num"
                style={{
                  fontSize: 34,
                  lineHeight: '40px',
                  whiteSpace: 'nowrap',
                }}
              >
                2.400.000 đ / năm
              </span>
              <span className="sm muted">Tối đa 200 thành viên</span>
            </div>
            <ul
              className="sm"
              style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
            >
              {PERKS.map((t) => (
                <li key={t} style={{ display: 'flex', gap: 8 }}>
                  <span
                    style={{
                      color: 'var(--success)',
                      display: 'inline-flex',
                      marginTop: 2,
                    }}
                  >
                    <Ic i={CircleCheck} size={16} />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <span className="cap muted">
              Giá và số thành viên là dữ liệu mẫu. Chưa có bước thanh toán: tạo
              tổ chức xong là dùng ngay, giai đoạn thử nghiệm chưa tính phí.
            </span>
          </div>
        </div>
      </form>
    </TeacherShell>
  );
}
