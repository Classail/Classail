import { defineMessages } from '@aquora/web-core/i18n';

/**
 * Quản trị hệ thống (E16, F67–F72): tổng quan, tổ chức, gói dịch vụ, tài khoản, chi phí AI, thông báo hệ thống.
 * Tên mục thanh bên ở `nav`; mỗi màn có `title`, `sub`. Màn chưa làm hiện `pending`.
 */
export const system = defineMessages(
  {
    group: 'Hệ thống',
    nav: {
      systemOverview: 'Tổng quan',
      systemOrgs: 'Tổ chức',
      systemPlans: 'Gói dịch vụ',
      systemAccounts: 'Tài khoản',
      systemAi: 'Chi phí AI',
      systemNotices: 'Thông báo hệ thống',
    },
    pending: {
      title: 'Màn này đang được làm',
      text: 'Chức năng sẽ có trong bản cập nhật tới ({task}).',
    },
    overview: {
      title: 'Tổng quan hệ thống',
      sub: 'Số liệu toàn nền tảng, hàng chờ và tình trạng dịch vụ',
    },
    orgs: {
      title: 'Tổ chức',
      sub: 'Tìm tổ chức, xem gói và mức đã dùng, tạm khoá khi cần',
    },
    org: {
      title: 'Chi tiết tổ chức',
      sub: 'Số đếm, gói dịch vụ và lịch sử thao tác',
    },
    plans: {
      title: 'Gói dịch vụ',
      sub: 'Danh mục gói và hạn mức áp cho tổ chức',
      create: 'Tạo gói',
      loadFailed: 'Chưa tải được danh mục gói.',
      empty: 'Chưa có gói nào',
      emptyText: 'Tạo gói đầu tiên để gán cho tổ chức ở màn chi tiết tổ chức.',
      assignNote:
        'Gán, gia hạn hay đổi gói cho một tổ chức ở màn chi tiết tổ chức. Thanh toán ghi tay ở ghi chú khi gán.',
      head: {
        plan: 'Gói',
        limits: 'Hạn mức',
        price: 'Ghi chú giá',
        orgs: 'Tổ chức đang dùng',
        status: 'Trạng thái',
      },
      limit: {
        members: '{n} thành viên',
        classes: '{n} lớp',
        live: '{n} live lớp cùng lúc',
        ai: '{n} lượt AI mỗi tháng',
      },
      noPrice: 'Chưa ghi',
      active: 'Đang bán',
      inactive: 'Ngừng bán',
      edit: 'Sửa',
      editOf: 'Sửa gói {name}',
      dialog: {
        createTitle: 'Tạo gói dịch vụ',
        editTitle: 'Sửa gói {name}',
        code: 'Mã gói',
        codeHint:
          '2 đến 32 ký tự chữ thường, số, gạch ngang; bắt đầu bằng chữ. Không đổi được sau khi tạo.',
        codeFixed: 'Mã gói không đổi sau khi tạo.',
        codeInvalid:
          'Mã gói 2 đến 32 ký tự chữ thường, số, gạch ngang và bắt đầu bằng chữ.',
        codeExists: 'Mã gói này đã có. Chọn mã khác.',
        name: 'Tên gói',
        nameRequired: 'Nhập tên gói.',
        description: 'Mô tả (tuỳ chọn)',
        limits: 'Hạn mức',
        limitsHint:
          'Hạ hạn mức không xoá dữ liệu đã có; tổ chức đã vượt chỉ bị chặn tạo thêm.',
        maxMembers: 'Thành viên tối đa',
        maxClasses: 'Lớp tối đa',
        maxConcurrentLive: 'Live lớp cùng lúc tối đa',
        aiCallsPerMonth: 'Lượt AI mỗi tháng',
        limitInvalid: 'Nhập số nguyên từ 0 đến {max}.',
        priceNote: 'Ghi chú giá (tuỳ chọn)',
        priceHint:
          'Ví dụ 2.000.000 đ/năm. Chỉ để ghi nhận, hệ thống không thu tiền.',
        active: 'Đang bán',
        activeHint:
          'Tắt để ngừng bán: không gán được cho tổ chức nữa, tổ chức đang dùng giữ nguyên gói.',
        cancel: 'Huỷ',
        save: 'Lưu',
        createSubmit: 'Tạo gói',
      },
      toast: {
        created: 'Đã tạo gói {name}',
        saved: 'Đã lưu gói {name}',
        failed: 'Chưa lưu được gói.',
      },
      forbidden: {
        title: 'Chỉ quản trị nền tảng xem được',
        text: 'Tài khoản này không có quyền quản trị nền tảng Aquora.',
      },
    },
    accounts: {
      title: 'Tài khoản',
      sub: 'Tra cứu tài khoản, khoá tài khoản vi phạm',
    },
    account: {
      title: 'Chi tiết tài khoản',
      sub: 'Tổ chức, vai trò và lịch sử thao tác',
    },
    ai: {
      title: 'Chi phí AI',
      sub: 'Lượt gọi, token và chi phí theo ngày, mô hình, tính năng',
    },
    notices: {
      title: 'Thông báo hệ thống',
      sub: 'Dải thông báo bảo trì, sự cố hiện trên trang Aquora',
    },
  },
  {
    group: 'System',
    nav: {
      systemOverview: 'Overview',
      systemOrgs: 'Organizations',
      systemPlans: 'Plans',
      systemAccounts: 'Accounts',
      systemAi: 'AI cost',
      systemNotices: 'System notices',
    },
    pending: {
      title: 'This screen is being built',
      text: 'It will arrive in an upcoming update ({task}).',
    },
    overview: {
      title: 'System overview',
      sub: 'Platform-wide figures, queues and service health',
    },
    orgs: {
      title: 'Organizations',
      sub: 'Find organizations, check plans and usage, suspend when needed',
    },
    org: {
      title: 'Organization details',
      sub: 'Counts, plan and action history',
    },
    plans: {
      title: 'Plans',
      sub: 'Plan catalog and the limits applied to organizations',
      create: 'New plan',
      loadFailed: "Couldn't load the plan catalog.",
      empty: 'No plans yet',
      emptyText:
        'Create the first plan, then assign it on an organization’s detail screen.',
      assignNote:
        'Assign, renew or change an organization’s plan on its detail screen. Record payments in the note when assigning.',
      head: {
        plan: 'Plan',
        limits: 'Limits',
        price: 'Price note',
        orgs: 'Organizations',
        status: 'Status',
      },
      limit: {
        members: '{n, plural, one {# member} other {# members}}',
        classes: '{n, plural, one {# class} other {# classes}}',
        live: '{n, plural, one {# concurrent class live} other {# concurrent class lives}}',
        ai: '{n, plural, one {# AI call a month} other {# AI calls a month}}',
      },
      noPrice: 'Not set',
      active: 'On sale',
      inactive: 'Retired',
      edit: 'Edit',
      editOf: 'Edit plan {name}',
      dialog: {
        createTitle: 'New plan',
        editTitle: 'Edit plan {name}',
        code: 'Plan code',
        codeHint:
          '2 to 32 lowercase letters, digits or hyphens, starting with a letter. It can’t be changed later.',
        codeFixed: 'The plan code can’t be changed after creation.',
        codeInvalid:
          'Use 2 to 32 lowercase letters, digits or hyphens, starting with a letter.',
        codeExists: 'This plan code is taken. Choose another.',
        name: 'Plan name',
        nameRequired: 'Enter a plan name.',
        description: 'Description (optional)',
        limits: 'Limits',
        limitsHint:
          'Lowering a limit never deletes data; organizations over the limit just can’t create more.',
        maxMembers: 'Max members',
        maxClasses: 'Max classes',
        maxConcurrentLive: 'Max concurrent class lives',
        aiCallsPerMonth: 'AI calls a month',
        limitInvalid: 'Enter a whole number from 0 to {max}.',
        priceNote: 'Price note (optional)',
        priceHint:
          'For example 2,000,000 VND a year. For records only; nothing is charged.',
        active: 'On sale',
        activeHint:
          'Turn off to retire the plan: it can’t be assigned any more, organizations using it keep it.',
        cancel: 'Cancel',
        save: 'Save',
        createSubmit: 'Create plan',
      },
      toast: {
        created: 'Plan {name} created',
        saved: 'Plan {name} saved',
        failed: "Couldn't save the plan.",
      },
      forbidden: {
        title: 'Platform admins only',
        text: 'This account isn’t an Aquora platform admin.',
      },
    },
    accounts: {
      title: 'Accounts',
      sub: 'Look up accounts, suspend accounts that break the rules',
    },
    account: {
      title: 'Account details',
      sub: 'Organizations, roles and action history',
    },
    ai: {
      title: 'AI cost',
      sub: 'Calls, tokens and cost by day, model and feature',
    },
    notices: {
      title: 'System notices',
      sub: 'Maintenance and incident banners shown on the Aquora site',
    },
  },
);
