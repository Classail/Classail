'use client';

import {
  ANTI_CHEAT_MAX_VIOLATIONS_MAX,
  ANTI_CHEAT_MAX_VIOLATIONS_MIN,
  ASSIGNMENT_TIME_LIMIT_MAX_MINUTES,
  ASSIGNMENT_TIME_LIMIT_MIN_MINUTES,
} from '@classail/contracts';
import { Switch, TextField } from '@classail/ui';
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
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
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
        <span className="label">{label}</span>
        <span className="sm muted">{hint}</span>
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

/**
 * Giới hạn thời gian (RB-109) và chống gian lận (RB-107) khi giao bài tự làm. Dùng ở thẻ Giao bài của T-04 và hộp
 * Giao bài ở trang môn học; nơi gọi giữ giá trị và đổi sang request bằng toAssignmentSettings.
 * `showErrors`: hiện lỗi ô sai (sau khi giảng viên bấm Giao bài), để không báo đỏ khi đang gõ dở.
 */
export function AssignmentSettingsFields({
  value,
  onChange,
  showErrors,
}: {
  value: AssignmentSettingsDraft;
  onChange: (next: AssignmentSettingsDraft) => void;
  showErrors?: boolean;
}) {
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
          hint={t('timeLimitHint', TIME_RANGE)}
          error={errors.timeLimit ? t('timeLimitError', TIME_RANGE) : undefined}
        />
      </div>
      <SwitchRow
        label={t('antiCheat')}
        hint={t('antiCheatHint')}
        checked={value.antiCheatOn}
        onChange={(antiCheatOn) => onChange({ ...value, antiCheatOn })}
      />
      {value.antiCheatOn && (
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
