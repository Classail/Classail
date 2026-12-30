'use client';

import {
  ANTI_CHEAT_MAX_VIOLATIONS_MAX,
  ANTI_CHEAT_MAX_VIOLATIONS_MIN,
  ASSIGNMENT_TIME_LIMIT_MAX_MINUTES,
  ASSIGNMENT_TIME_LIMIT_MIN_MINUTES,
} from '@classail/contracts';
import { Switch, TextField } from '@classail/ui';
import { ProChip } from '../../components/ProChip';
import { usePlanDialog } from '../../lib/plan';
import { useT } from '@classail/web-core/i18n';
import { dAssignmentSettings } from '../../lib/i18n/messages/d-assignment-settings';
import {
  ANTI_CHEAT_FLAGS,
  assignmentSettingsErrors,
  type AssignmentSettingsDraft,
} from './assignmentSettings';

const TIME_RANGE = {
  min: ASSIGNMENT_TIME_LIMIT_MIN_MINUTES,
  max: ASSIGNMENT_TIME_LIMIT_MAX_MINUTES,
};
const VIOLATION_RANGE = {
  min: ANTI_CHEAT_MAX_VIOLATIONS_MIN,
  max: ANTI_CHEAT_MAX_VIOLATIONS_MAX,
};

/** Một dòng công tắc: nhãn và gợi ý bên trái, công tắc bên phải. */
function SwitchRow({
  label,
  hint,
  checked,
  onChange,
  pro = false,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  /** Gói đang dùng chưa có tính năng này: gắn nhãn Pro. */
  pro?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 16,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span className="label">
          {label} {pro && <ProChip />}
        </span>
        <span className="sm muted">{hint}</span>
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

/**
 * Giới hạn thời gian (RB-109) và chống gian lận (RB-107) khi giao bài tự làm. Dùng ở thẻ Giao bài của T-04 và hộp
 * Giao bài ở trang môn học; nơi gọi giữ giá trị và đổi sang request bằng toAssignmentSettings.
 * `antiCheatAllowed`: gói của chủ lớp có chống gian lận (RB-134); chưa có thì bật công tắc mở lời giới thiệu gói.
 * `showErrors`: hiện lỗi ô sai (sau khi giảng viên bấm Giao bài), để không báo đỏ khi đang gõ dở.
 */
export function AssignmentSettingsFields({
  value,
  onChange,
  antiCheatAllowed,
  showErrors,
  dueSet = false,
}: {
  value: AssignmentSettingsDraft;
  onChange: (next: AssignmentSettingsDraft) => void;
  antiCheatAllowed: boolean;
  showErrors?: boolean;
  /** Đang đặt hạn nộp: nhắc rằng bắt đầu sát hạn thì không còn đủ số phút này (RB-154). */
  dueSet?: boolean;
}) {
  const introduce = usePlanDialog((s) => s.open);
  const antiCheatOn = antiCheatAllowed && value.antiCheatOn;
  const t = useT(dAssignmentSettings);
  const errors = showErrors ? assignmentSettingsErrors(value) : {};
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ maxWidth: 440 }}>
        <TextField
          label={t('timeLimit')}
          inputMode="numeric"
          placeholder={t('timeLimitPlaceholder')}
          value={value.timeLimit}
          onChange={(e) => onChange({ ...value, timeLimit: e.target.value })}
          hint={[
            t('timeLimitHint', TIME_RANGE),
            ...(dueSet ? [t('timeLimitDueHint')] : []),
          ].join(' ')}
          error={errors.timeLimit ? t('timeLimitError', TIME_RANGE) : undefined}
        />
      </div>
      <SwitchRow
        label={t('antiCheat')}
        hint={t('antiCheatHint')}
        pro={!antiCheatAllowed}
        checked={antiCheatOn}
        onChange={(on) =>
          antiCheatAllowed
            ? onChange({ ...value, antiCheatOn: on })
            : introduce('ANTI_CHEAT')
        }
      />
      {antiCheatOn && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            paddingLeft: 16,
            borderLeft: '2px solid var(--border)',
          }}
        >
          {ANTI_CHEAT_FLAGS.map((flag) => (
            <SwitchRow
              key={flag}
              label={t(`flag.${flag}`)}
              hint={t(`flagHint.${flag}`)}
              checked={value.flags[flag]}
              onChange={(on) =>
                onChange({ ...value, flags: { ...value.flags, [flag]: on } })
              }
            />
          ))}
          <div style={{ maxWidth: 440 }}>
            <TextField
              label={t('maxViolations')}
              inputMode="numeric"
              placeholder={t('maxViolationsPlaceholder')}
              value={value.maxViolations}
              onChange={(e) =>
                onChange({ ...value, maxViolations: e.target.value })
              }
              hint={t('maxViolationsHint', VIOLATION_RANGE)}
              error={
                errors.maxViolations
                  ? t('maxViolationsError', VIOLATION_RANGE)
                  : undefined
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
