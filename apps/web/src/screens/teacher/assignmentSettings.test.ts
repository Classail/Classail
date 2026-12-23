import {
  DEFAULT_ASSIGNMENT_SETTINGS,
  assignmentSettingsErrors,
  toAssignmentSettings,
  type AssignmentSettingsDraft,
} from './assignmentSettings';

const draft = (
  patch: Partial<AssignmentSettingsDraft> = {},
): AssignmentSettingsDraft => ({ ...DEFAULT_ASSIGNMENT_SETTINGS, ...patch });

describe('toAssignmentSettings: cài đặt gửi lên POST /assignments (RB-107, RB-109)', () => {
  it('mặc định không giới hạn thời gian, không bật chống gian lận', () => {
    expect(toAssignmentSettings(draft())).toEqual({
      timeLimitMinutes: null,
      antiCheat: null,
    });
  });

  it('gửi số phút đã trim', () => {
    expect(toAssignmentSettings(draft({ timeLimit: ' 45 ' }))).toEqual({
      timeLimitMinutes: 45,
      antiCheat: null,
    });
  });

  it.each(['0', '301', '1.5', '-5', '30p'])(
    'giới hạn thời gian "%s" sai thì không gửi',
    (timeLimit) => {
      expect(toAssignmentSettings(draft({ timeLimit }))).toBeNull();
      expect(assignmentSettingsErrors(draft({ timeLimit }))).toEqual({
        timeLimit: true,
      });
    },
  );

  it('nhận hai đầu khoảng 1 và 300 phút', () => {
    expect(
      toAssignmentSettings(draft({ timeLimit: '1' }))?.timeLimitMinutes,
    ).toBe(1);
    expect(
      toAssignmentSettings(draft({ timeLimit: '300' }))?.timeLimitMinutes,
    ).toBe(300);
  });

  it('bật chống gian lận gửi đủ năm cờ và maxViolations null khi để trống', () => {
    expect(toAssignmentSettings(draft({ antiCheatOn: true }))).toEqual({
      timeLimitMinutes: null,
      antiCheat: {
        detectLeavePage: true,
        requireFullscreen: false,
        blockCopy: false,
        blurOnLeave: true,
        watermark: false,
        maxViolations: null,
      },
    });
  });

  it('gửi số lần vi phạm tối đa khi nhập 1 đến 20', () => {
    const result = toAssignmentSettings(
      draft({ antiCheatOn: true, maxViolations: '3' }),
    );
    expect(result?.antiCheat?.maxViolations).toBe(3);
  });

  it.each(['0', '21', 'ba'])(
    'số lần vi phạm "%s" sai thì không gửi',
    (maxViolations) => {
      const d = draft({ antiCheatOn: true, maxViolations });
      expect(toAssignmentSettings(d)).toBeNull();
      expect(assignmentSettingsErrors(d)).toEqual({ maxViolations: true });
    },
  );

  it('tắt chống gian lận thì gửi null và bỏ qua ô số vi phạm đang sai', () => {
    const d = draft({
      antiCheatOn: false,
      maxViolations: '99',
      flags: { ...DEFAULT_ASSIGNMENT_SETTINGS.flags, watermark: true },
    });
    expect(assignmentSettingsErrors(d)).toEqual({});
    expect(toAssignmentSettings(d)).toEqual({
      timeLimitMinutes: null,
      antiCheat: null,
    });
  });
});
