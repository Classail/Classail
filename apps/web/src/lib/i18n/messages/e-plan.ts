import { defineMessages } from '@classail/web-core/i18n';

/** Gói cá nhân: mục Gói trong Cài đặt, hộp giới thiệu Cá nhân Pro, dải nhắc hết hạn (BRD mục 7.9). */
export const ePlan = defineMessages(
  {
    pro: 'Pro',
    proName: 'Cá nhân Pro',
    freeName: 'Miễn phí',
    see: 'Xem gói',
    seePro: 'Xem gói Pro',
    later: 'Để sau',
    write: 'Viết thư',
    writeRenew: 'Viết thư gia hạn',
    intro: {
      GRADEBOOK: {
        title: 'Bảng điểm có trong gói Cá nhân Pro',
        text: 'Điểm mọi bài và phiên live của lớp trong một bảng, xuất ra Excel.',
      },
      ROSTER_IMPORT: {
        title: 'Nhập danh sách có trong gói Cá nhân Pro',
        text: 'Thêm cả lớp một lần bằng MSSV, họ tên, email.',
      },
      CLASS_LIVE: {
        title: 'Live lớp có trong gói Cá nhân Pro',
        text: 'Kết quả live tự ghép vào đúng người trong danh sách. Live bằng mã PIN thì gói nào cũng dùng được.',
      },
      SUBJECTS: {
        title: 'Môn học có trong gói Cá nhân Pro',
        text: 'Gom lớp theo môn và học kỳ, dùng một kho quiz cho nhiều lớp.',
      },
      ANTI_CHEAT: {
        title: 'Chống gian lận có trong gói Cá nhân Pro',
        text: 'Ghi nhận rời trang, chặn sao chép và yêu cầu toàn màn hình khi người học làm bài.',
      },
      LMS: {
        title: 'Tích hợp LMS có trong gói Cá nhân Pro',
        text: 'Người học mở bài Classail ngay trong khoá học Moodle, Canvas hay LMS khác.',
      },
    },
    compare: {
      feature: 'Tính năng',
      classes: 'Lớp chưa lưu trữ',
      learners: 'Người học',
      gradebook: 'Bảng điểm, xuất Excel',
      roster: 'Nhập danh sách theo MSSV',
      live: 'Live lớp, môn học, học kỳ',
      antiCheat: 'Chống gian lận khi làm bài',
      lms: 'Nối LMS như Moodle, Canvas',
      no: 'Không',
      yes: 'Có',
      lmsCount: '{count} LMS',
    },
    contact: {
      use: 'Để dùng Pro,',
      renew: 'Để gia hạn,',
      again: 'Để dùng lại Pro,',
      mailBefore: 'viết thư tới',
      mailAfter: 'ghi email tài khoản',
      noMail: 'liên hệ đội vận hành Classail và cho biết email tài khoản',
      free: 'Người học của bạn không phải trả tiền.',
      subject: 'Đăng ký gói Cá nhân Pro',
      subjectRenew: 'Gia hạn gói Cá nhân Pro',
      body: 'Chào Classail,\n\nTôi muốn dùng gói Cá nhân Pro cho tài khoản {email}.\n',
    },
    banner: {
      expiring: 'Gói {plan} còn {days} ngày. Hết hạn {date}.',
      expiringToday: 'Gói {plan} hết hạn hôm nay.',
      grace:
        'Gói {plan} đã hết hạn ngày {date}. Bạn vẫn dùng bình thường đến {grace}.',
      ended:
        'Gói {plan} đã hết hạn. Bảng điểm chỉ xem được, lớp vẫn giao bài bình thường.',
    },
    section: {
      current: 'Gói đang dùng',
      forever: 'Không hết hạn',
      expiresOn: 'Hết hạn {date}',
      since: 'Từ ngày {date}',
      usedClasses: 'Lớp chưa lưu trữ',
      usedLearners: 'Người học ở mọi lớp',
      usedLive: 'Live lớp cùng lúc',
      usedAi: 'Lượt AI tháng này',
      overClasses:
        'Lớp cũ vẫn dùng bình thường. Còn dưới {max} lớp mới tạo thêm được.',
      overLearners: 'Không ai bị loại khỏi lớp. Người mới chưa vào thêm được.',
      proAdds: 'Cá nhân Pro có thêm',
      expiringTitle: 'Còn {days} ngày.',
      expiringToday: 'Gói hết hạn hôm nay.',
      expiringText:
        'Quá ngày {date} bạn vẫn dùng bình thường thêm {grace} ngày, rồi tài khoản về gói Miễn phí.',
      graceTitle: 'Gói đã hết hạn ngày {date}.',
      graceText:
        'Bạn vẫn dùng bình thường đến {grace}, rồi tài khoản về gói Miễn phí.',
      endedTitle: '{plan} đã hết hạn ngày {date}.',
      endedText: 'Lớp, điểm và kết quả cũ còn nguyên.',
      lockedTitle: 'Đang tạm khoá',
      locked: {
        gradebook: 'Bảng điểm chỉ xem và xuất file.',
        tools: 'Không nhập danh sách, mở live lớp, sửa môn học.',
        lms: 'Bài mở từ LMS báo gói của giảng viên đã hết hạn.',
      },
    },
    limit: {
      title: 'Bạn đã có {max} lớp, mức tối đa của gói {plan}',
      /** Còn nhiều lớp hơn hạn mức sau khi Pro hết hạn (RB-126). */
      overTitle: 'Bạn đang có {used} lớp, gói {plan} có tối đa {max}',
      overText:
        'Lưu trữ lớp không dùng nữa đến khi còn dưới {max} lớp rồi tạo lớp mới, hoặc xem gói Cá nhân Pro để có {pro} lớp. Lớp đã lưu trữ vẫn giữ kết quả.',
      text: 'Lưu trữ một lớp không dùng nữa rồi tạo lớp mới, hoặc xem gói Cá nhân Pro để có {pro} lớp. Lớp đã lưu trữ vẫn giữ kết quả.',
      textPro:
        'Lưu trữ một lớp không dùng nữa rồi tạo lớp mới. Lớp đã lưu trữ vẫn giữ kết quả.',
      choose: 'Chọn lớp để lưu trữ',
      full: 'Đã đủ {max} người học của gói {plan}.',
      fullText:
        'Người mới nhập mã sẽ không vào được. Người đang học không bị ảnh hưởng.',
    },
  },
  {
    pro: 'Pro',
    proName: 'Personal Pro',
    freeName: 'Free',
    see: 'View plan',
    seePro: 'View Pro plan',
    later: 'Not now',
    write: 'Write an email',
    writeRenew: 'Email to renew',
    intro: {
      GRADEBOOK: {
        title: 'The gradebook is part of Personal Pro',
        text: 'Grades from every assignment and live session in one table, with Excel export.',
      },
      ROSTER_IMPORT: {
        title: 'Importing a list is part of Personal Pro',
        text: 'Add the whole class at once with student IDs, names and emails.',
      },
      CLASS_LIVE: {
        title: 'Class live is part of Personal Pro',
        text: 'Live results are matched to the right person on your list. Live with a PIN works on every plan.',
      },
      SUBJECTS: {
        title: 'Courses are part of Personal Pro',
        text: 'Group classes by course and semester, and share one quiz bank between classes.',
      },
      ANTI_CHEAT: {
        title: 'Anti-cheating is part of Personal Pro',
        text: 'Record when learners leave the page, block copying and require full screen during an assignment.',
      },
      LMS: {
        title: 'LMS integration is part of Personal Pro',
        text: 'Learners open Classail work right inside their Moodle, Canvas or other LMS course.',
      },
    },
    compare: {
      feature: 'Feature',
      classes: 'Active classes',
      learners: 'Learners',
      gradebook: 'Gradebook, Excel export',
      roster: 'Import a list with student IDs',
      live: 'Class live, courses, semesters',
      antiCheat: 'Anti-cheating for assignments',
      lms: 'Connect an LMS such as Moodle, Canvas',
      no: 'No',
      yes: 'Yes',
      lmsCount: '{count} LMSs',
    },
    contact: {
      use: 'To use Pro,',
      renew: 'To renew,',
      again: 'To use Pro again,',
      mailBefore: 'write to',
      mailAfter: 'and include your account email',
      noMail: 'contact the Classail team and give your account email',
      free: "Your learners don't pay anything.",
      subject: 'Personal Pro plan request',
      subjectRenew: 'Personal Pro plan renewal',
      body: "Hello Classail,\n\nI'd like the Personal Pro plan for the account {email}.\n",
    },
    banner: {
      expiring: 'Your {plan} plan ends on {date}. Days left: {days}.',
      expiringToday: 'Your {plan} plan ends today.',
      grace:
        'Your {plan} plan ended on {date}. Everything keeps working until {grace}.',
      ended:
        'Your {plan} plan has ended. The gradebook is view only; you can still assign work to your classes.',
    },
    section: {
      current: 'Current plan',
      forever: "Doesn't expire",
      expiresOn: 'Ends on {date}',
      since: 'Since {date}',
      usedClasses: 'Active classes',
      usedLearners: 'Learners in all classes',
      usedLive: 'Class live sessions at once',
      usedAi: 'AI uses this month',
      overClasses:
        'Your existing classes keep working. You can create more once you have fewer than {max}.',
      overLearners: "Nobody is removed from a class. New learners can't join.",
      proAdds: 'What Personal Pro adds',
      expiringTitle: 'Days left: {days}.',
      expiringToday: 'Your plan ends today.',
      expiringText:
        'After {date} everything keeps working for {grace} more days, then your account moves to the Free plan.',
      graceTitle: 'Your plan ended on {date}.',
      graceText:
        'Everything keeps working until {grace}, then your account moves to the Free plan.',
      endedTitle: '{plan} ended on {date}.',
      endedText: 'Your classes, grades and past results are all still here.',
      lockedTitle: 'Paused for now',
      locked: {
        gradebook: 'The gradebook can only be viewed and exported.',
        tools: "You can't import lists, start class live or edit courses.",
        lms: "Work opened from an LMS says the teacher's plan has ended.",
      },
    },
    limit: {
      title: 'You have {max} classes, the most the {plan} plan allows',
      overTitle: 'You have {used} classes; the {plan} plan allows {max}',
      overText:
        'Archive classes you no longer use until you have fewer than {max}, then create a new one, or view the Personal Pro plan for {pro} classes. Archived classes keep their results.',
      text: 'Archive a class you no longer use and create a new one, or see Personal Pro for {pro} classes. Archived classes keep their results.',
      textPro:
        'Archive a class you no longer use, then create a new one. Archived classes keep their results.',
      choose: 'Choose a class to archive',
      full: 'You have reached the {max} learners of the {plan} plan.',
      fullText:
        "New people who enter the code can't join. Current learners are not affected.",
    },
  },
);
