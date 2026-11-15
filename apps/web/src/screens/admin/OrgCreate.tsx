'use client';

import { useState } from 'react';
import { useNavigate } from '@/lib/router';
import { CircleCheck } from 'lucide-react';
import { TeacherShell } from '../../shells';
import type {
  CreateOrganizationRequest,
  OrganizationView,
} from '@aquora/contracts';
import { api, errorMessage, fieldErrors, isApiError } from '@/lib/api';
import { hasRole, useMe, useSession } from '@/lib/session';
import { Badge, Button, Card, Ic, Notice, TextField, toast } from '../../ui';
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
  const load = useSession((s) => s.load);
  const setMode = useSession((s) => s.setMode);
  // RB-44: tài khoản đã dạy hoặc học không thành tài khoản quản trị. /me chỉ cho biết vai trò Giảng viên, Người học;
  // tài khoản đã soạn quiz hay làm bài thì API trả ACCOUNT_IN_USE khi bấm tạo.
  const [inUse, setInUse] = useState(false);
  const blocked = inUse || hasRole(me, 'TEACHER') || hasRole(me, 'LEARNER');
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; domain?: string }>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || blocked) return;
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Nhập tên trường hoặc tổ chức.';
    if (domain.trim() && !DOMAIN_RE.test(domain.trim()))
      next.domain = 'Tên miền chưa đúng, ví dụ hcmus.edu.vn.';
    setErrors(next);
    if (next.name || next.domain) return;
    const body: CreateOrganizationRequest = { name: name.trim() };
    if (domain.trim()) body.domain = domain.trim().toLowerCase();
    setSaving(true);
    try {
      await api<OrganizationView>('/organizations', { method: 'POST', body });
      // API đặt tổ chức mới làm tổ chức đang làm việc; tải lại /me để có vai trò Quản trị.
      await load();
      setMode('admin');
      toast('Đã tạo tổ chức');
      nav(P.orgMembers);
    } catch (err) {
      if (isApiError(err, 'ACCOUNT_IN_USE')) setInUse(true);
      else if (isApiError(err, 'VALIDATION_FAILED')) {
        const f = fieldErrors(err);
        setErrors({ name: f.name, domain: f.domain });
        if (!f.name && !f.domain) toast(errorMessage(err), 'danger');
      } else toast(errorMessage(err, 'Chưa tạo được tổ chức.'), 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <TeacherShell
      role="admin"
      active="Thành viên"
      title="Đăng ký tổ chức"
      sub="Dành cho người đại diện trường hoặc tổ chức"
    >
      <form
        onSubmit={(e) => void submit(e)}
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
            <Button type="submit" disabled={blocked || saving}>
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
