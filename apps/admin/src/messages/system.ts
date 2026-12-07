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
