import { defineMessages } from '@classail/web-core/i18n';

/**
 * Trang Trợ giúp (/help): hướng dẫn ngắn cho giảng viên, sinh viên và liên hệ hỗ trợ. Tên nút, tab trong các bước
 * phải khớp chữ trên màn hình tương ứng; đổi chữ ở màn nào thì sửa bước ở đây.
 */
export const gHelp = defineMessages(
  {
    title: 'Trợ giúp',
    intro:
      'Hướng dẫn ngắn các việc thường làm trên Classail. Chọn nhóm phù hợp với bạn.',
    tabsLabel: 'Nhóm hướng dẫn',
    tab: {
      teacher: 'Giảng viên',
      learner: 'Sinh viên',
      account: 'Tài khoản và hỗ trợ',
      /** Nhãn gọn cho ba tab chia đều hàng trên điện thoại. */
      accountShort: 'Tài khoản',
    },
    menu: 'Trợ giúp',
    footer: 'Trợ giúp',
    version: 'Phiên bản {version}',
    teacher: {
      noteTitle: 'Gói Miễn phí và Cá nhân Pro',
      note: 'Gói nào cũng soạn quiz, tổ chức live bằng mã PIN, tạo nhóm và giao bài. Bảng điểm, nhập danh sách, live lớp, môn học và chống gian lận có trong gói Cá nhân Pro. Xem gói của bạn ở Cài đặt, mục Gói.',
      quiz: {
        title: 'Soạn quiz',
        s1: 'Mở mục Quiz, bấm Tạo quiz. Có sẵn câu hỏi trong file thì bấm Nhập từ file (JSON, CSV UTF-8 hoặc .xlsx).',
        s2: 'Đặt tên quiz, bấm Thêm slide rồi chọn dạng câu: Một đáp án, Nhiều đáp án, Đúng / Sai, Điền đáp án, Sắp xếp, Ghép cặp, Khảo sát, Trả lời mở. Bản nháp tự lưu.',
        s3: 'Bấm Kiểm tra & xuất bản, sửa các mục còn thiếu rồi bấm Xuất bản. Bật Công khai nếu muốn mọi người tìm thấy quiz; quiz hiện ở Quiz, tab Thư viện sau khi quản trị nền tảng duyệt.',
        s4: 'Quiz đã xuất bản chỉ đọc. Muốn sửa thì bấm Tạo bản sửa rồi xuất bản lại; hoạt động đang mở vẫn dùng bản cũ.',
        tip: 'File nhập tối đa 2 MB; mỗi quiz tối đa 100 câu nên mỗi file cũng tối đa 100 câu; file có dòng lỗi thì không câu nào được nhập. Câu Khảo sát và Trả lời mở không tính điểm.',
      },
      subject: {
        title: 'Môn học và lớp',
        s1: 'Ở mục Nhóm, bấm Môn học rồi Tạo môn, nhập Mã môn (ví dụ CSC10003) và Tên môn.',
        s2: 'Trong môn, ở mục Lớp theo học kỳ, bấm Tạo lớp rồi chọn học kỳ và năm học. Lớp cũ chưa thuộc môn nào nằm ở Chưa phân loại; bấm Xếp vào môn để chuyển.',
        s3: 'Ở mục Kho quiz, bấm Thêm quiz để gom quiz dùng cho môn. Một quiz dùng được cho nhiều lớp.',
        s4: 'Ở mục Dùng quiz cho lớp, chọn quiz và lớp rồi bấm Giao bài hoặc Mở live.',
        tip: 'Mã môn không được trùng giữa các môn của bạn, kể cả môn đã lưu trữ.',
      },
      students: {
        title: 'Nhập sinh viên vào lớp',
        s1: 'Mở nhóm ở mục Nhóm, bấm Nhập danh sách. Bấm Tải file mẫu để lấy file .csv có ba cột MSSV, Họ và tên, Email.',
        s2: 'Chọn file .csv hoặc .xlsx, tối đa 500 dòng. Bảng xem trước đánh dấu từng dòng: hợp lệ, đã có tài khoản, đã ở trong lớp, hoặc lỗi như thiếu MSSV, email không hợp lệ, MSSV trùng.',
        s3: 'Bấm nút Nhập sinh viên ở cuối hộp thoại để xác nhận. Sinh viên chưa có tài khoản nhận email kích hoạt; ai đã có tài khoản được thêm vào lớp ngay.',
        s4: 'Nhãn Chưa kích hoạt nằm cạnh tên trong danh sách. Bấm Gửi lại kích hoạt cho từng người, hoặc Gửi lại tất cả chưa kích hoạt.',
        s5: 'Sinh viên cũng tự vào lớp được bằng Mã tham gia: bấm Chiếu mã QR cho cả lớp quét, hoặc Sao chép link. Mã bị lộ thì bấm Đổi mã; thành viên hiện tại vẫn ở lại lớp.',
      },
      live: {
        title: 'Mở live ở lớp hoặc bằng mã PIN',
        s1: 'Ở Quiz, bấm Tổ chức trên một quiz đã xuất bản rồi chọn Quiz trực tiếp. Trong môn học, bấm Mở live cũng được.',
        s2: 'Ở Đối tượng, chọn Mở bằng mã PIN để ai cũng vào được mà không cần tài khoản, hoặc chọn lớp để người tham gia điền Biểu mẫu vào live (ví dụ MSSV và Họ tên).',
        s3: 'Chọn Cách chuyển câu (Chủ phiên chuyển câu hoặc Tự động theo người tham gia) và thời gian mỗi câu từ 10 đến 300 giây, rồi bấm Tạo phiên.',
        s4: 'Chiếu màn hình chờ để người tham gia nhập PIN hoặc quét mã QR. Có ít nhất một người thì bấm Bắt đầu phiên; bấm Chuyển câu để sang câu tiếp.',
        s5: 'Bấm Kết thúc phiên rồi Xem báo cáo để xem kết quả theo người tham gia, theo câu và Xuất CSV. Báo cáo cũng có ở mục Hoạt động.',
        tip: 'Sau khi bắt đầu thì không đổi được cách chuyển câu; phiên đã kết thúc không mở lại được.',
      },
      homework: {
        title: 'Giao bài về nhà',
        s1: 'Trên trang lớp, bấm Giao bài cho lớp và chọn quiz. Ở Tổ chức quiz, chọn Giao bài cũng được.',
        s2: 'Ở Giao cho, chọn lớp hoặc Link mở, rồi bấm Giao bài. Danh sách lớp được chốt lúc giao: người vào lớp sau không nhận bài này.',
        s3: 'Trang theo dõi cho biết ai Đã nộp, Đang làm, Chưa bắt đầu hay Chưa kích hoạt. Bấm Gửi lại email cho người chưa kích hoạt.',
        s4: 'Tới hạn thì bấm Đóng bài. Bài đang làm được chốt với các câu đã trả lời, và lúc này sinh viên mới thấy điểm và đáp án. Bài đã đóng vẫn mở lại được: bấm Mở lại để người chưa làm kịp làm tiếp.',
        s5: 'Điểm vào Bảng điểm trên trang lớp theo thang 10; bấm Xuất Excel (.xlsx) để tải về.',
        tip: 'Mỗi tài khoản làm một lượt, không giới hạn giờ. Classail không tự đóng bài theo hạn: hãy báo hạn cho lớp và tự bấm Đóng bài.',
      },
    },
    learner: {
      noteTitle: 'Tài khoản sinh viên',
      note: 'Tài khoản sinh viên được tạo khi giảng viên nhập danh sách lớp. Tài khoản tự đăng ký là tài khoản cá nhân, vào lớp được ngay bằng mã giảng viên đưa.',
      activate: {
        title: 'Kích hoạt tài khoản',
        s1: 'Mở email "Kích hoạt tài khoản Classail của bạn" và bấm Kích hoạt tài khoản. Liên kết dùng được trong 7 ngày.',
        s2: 'Nhập Tên hiển thị và Mật khẩu (ít nhất 8 ký tự), bấm Kích hoạt và tiếp tục. Bạn được đăng nhập ngay.',
        s3: 'Liên kết đã hết hạn hoặc đã dùng: nhập email ở trang đó và bấm Gửi lại email kích hoạt (tối đa 5 lần mỗi giờ), hoặc nhờ giảng viên gửi lại.',
        tip: 'Không thấy email thì xem thư mục Spam hoặc Quảng cáo.',
      },
      joinClass: {
        title: 'Vào lớp bằng mã',
        s1: 'Ở mục Nhóm, bấm Vào bằng mã, nhập Mã nhóm 6 ký tự giảng viên đưa (ví dụ K7P2QX) rồi bấm Vào nhóm.',
        s2: 'Hoặc quét mã QR giảng viên chiếu trên lớp: mã được điền sẵn.',
        s3: 'Bài giảng viên giao hiện ở Trang chủ, mục Bài cần làm, và trong trang của nhóm.',
      },
      homework: {
        title: 'Làm bài về nhà',
        s1: 'Ở Trang chủ, mục Bài cần làm, bấm Làm bài rồi bấm Bắt đầu. Bấm Mọi bài để xem cả bài đã nộp và đã chốt.',
        s2: 'Mỗi câu trả lời được lưu ngay. Bạn có thể dừng rồi bấm Làm tiếp sau, kể cả trên máy khác. Bấm Câu trước, Câu tiếp để chuyển câu.',
        s3: 'Bấm Nộp bài. Hộp thoại nhắc các câu chưa trả lời; đã nộp thì không sửa được.',
        tip: 'Mỗi tài khoản làm một lượt, không giới hạn giờ. Giảng viên đóng bài trước khi bạn nộp thì bài được chốt với các câu đã lưu.',
      },
      live: {
        title: 'Vào live',
        s1: 'Ở trang đầu của Classail, nhập Mã PIN 6 số giảng viên chiếu rồi bấm Vào phòng, hoặc quét mã QR trên màn chiếu.',
        s2: 'Nhập Tên hiển thị (tối đa 16 ký tự), chọn nhân vật nếu muốn, rồi bấm Vào phòng. Live của lớp hỏi thêm thông tin như MSSV và Họ tên; đăng nhập trước để điền sẵn.',
        s3: 'Trả lời trên máy của bạn khi câu hỏi hiện lên. Kết quả và bảng xếp hạng hiện khi phiên kết thúc.',
      },
      grades: {
        title: 'Xem điểm',
        s1: 'Điểm bài về nhà hiện khi giảng viên đóng bài. Ở mục Hoạt động, mở Tôi tham gia rồi bấm vào bài đã nộp để xem điểm và Xem lại từng câu.',
        s2: 'Ở Trang chủ, bấm Mọi bài rồi Điểm của tôi để xem điểm từng lớp theo thang 10 và điểm trung bình. Mục chưa làm ghi Chưa tham gia.',
        s3: 'Điểm live hiện khi phiên kết thúc.',
      },
    },
    account: {
      settings: {
        title: 'Cài đặt',
        s1: 'Mở menu tài khoản (tên của bạn ở góc màn hình) và chọn Cài đặt. Trên điện thoại, bấm ☰ rồi Cài đặt.',
        s2: 'Ở mục Tài khoản, đổi Tên hiển thị trong Hồ sơ. Mục Giao diện chọn Sáng, Tối hoặc Theo máy; mục Ngôn ngữ chọn Tiếng Việt hoặc English.',
        s3: 'Bấm Đổi mật khẩu để nhận mã và liên kết đặt lại qua email (hiệu lực 1 giờ). Quên mật khẩu thì bấm Quên mật khẩu? ở trang đăng nhập.',
        s4: 'Ở mục Quyền riêng tư, bấm Tải dữ liệu của tôi để tải bản JSON, hoặc Xoá tài khoản của tôi. Xoá tài khoản không hoàn tác được; tên và email được ẩn danh, kết quả học tập vẫn giữ cho lớp.',
      },
      report: {
        title: 'Báo cáo quiz vi phạm',
        s1: 'Mở Quiz, tab Thư viện, chọn quiz, bấm Tự chơi, rồi bấm Báo cáo vi phạm. Cần đăng nhập để báo cáo.',
        s2: 'Chọn lý do, thêm ghi chú nếu cần (tối đa 500 ký tự), rồi bấm Gửi báo cáo. Quản trị nền tảng xem xét báo cáo; tác giả quiz không biết ai đã báo cáo.',
      },
      contact: {
        title: 'Liên hệ hỗ trợ',
        feedbackTitle: 'Góp ý và liên hệ',
        feedback:
          'Gặp lỗi hoặc muốn đề xuất thay đổi, gửi ngay tại đây. Không cần tài khoản.',
        private: 'Cần trao đổi riêng thì gửi email tới',
        emailBefore: 'Gặp lỗi hoặc cần giúp đỡ, gửi email tới',
        emailAfter:
          '. Ghi email tài khoản, trang đang dùng và mô tả lỗi, kèm ảnh chụp màn hình nếu có. Không gửi mật khẩu.',
        noEmail:
          'Gặp lỗi hoặc cần giúp đỡ, liên hệ khoa hoặc bộ môn của bạn. Không gửi mật khẩu cho bất kỳ ai.',
        learner:
          'Câu hỏi về lớp, bài hay điểm: liên hệ giảng viên phụ trách lớp.',
      },
    },
  },
  {
    title: 'Help',
    intro:
      'Short guides for common tasks in Classail. Pick the group that fits you.',
    tabsLabel: 'Guide groups',
    tab: {
      teacher: 'Teachers',
      learner: 'Students',
      account: 'Account and support',
      accountShort: 'Account',
    },
    menu: 'Help',
    footer: 'Help',
    version: 'Version {version}',
    teacher: {
      noteTitle: 'Free and Personal Pro plans',
      note: 'Every plan lets you create quizzes, host live sessions with a PIN, create groups and assign work. The gradebook, list import, class live, courses and anti-cheating are part of Personal Pro. See your plan under Settings, Plan.',
      quiz: {
        title: 'Create a quiz',
        s1: 'Open the Quiz tab and select Create quiz. If your questions are in a file, select Import from file (JSON, UTF-8 CSV or .xlsx).',
        s2: 'Name the quiz, select Add slide and pick a question type: Single choice, Multiple choice, True / False, Fill in the blank, Ordering, Matching, Poll, Open-ended. The draft saves automatically.',
        s3: 'Select Check & publish, fix anything missing, then select Publish. Turn on Public if you want everyone to find the quiz; it appears under Quizzes, in the Library tab, once a platform admin approves it.',
        s4: 'A published quiz is read-only. To change it, select Create revision and publish again; open activities keep using the old version.',
        tip: 'An import file can be up to 2 MB; a quiz holds up to 100 questions, so a file can too; if any row has an error, nothing is imported. Poll and Open-ended questions are not scored.',
      },
      subject: {
        title: 'Courses and classes',
        s1: 'Under Groups, select Courses, then Create course, and enter the course code (for example CSC10003) and course name.',
        s2: 'In the course, under Classes by semester, select Create class and pick the semester and school year. Older classes without a course are under Unsorted; select Add to course to move them.',
        s3: 'Under Quiz bank, select Add quiz to collect the quizzes for the course. One quiz can be used with many classes.',
        s4: 'Under Use a quiz with a class, pick a quiz and a class, then select Assign or Start live.',
        tip: 'Course codes must be unique among your courses, archived ones included.',
      },
      students: {
        title: 'Import students into a class',
        s1: 'Open the group under Groups and select Import students. Select Download template to get a .csv file with three columns: student ID (MSSV), full name (Họ và tên) and Email.',
        s2: 'Choose a .csv or .xlsx file with up to 500 rows. The preview marks each row as valid, already has an account, already in the class, or an error such as a missing student ID, an invalid email or a duplicate student ID.',
        s3: 'Select the Import students button at the bottom of the dialog to confirm. Students without an account get an activation email; students who already have one are added right away.',
        s4: 'The Status column shows who is Not activated. Select Resend activation for one person, or Resend to all not activated.',
        s5: 'Students can also join with the join code: select Show QR code for the class to scan, or Copy link. If the code leaks, select Change code; current members stay in the class.',
      },
      live: {
        title: 'Run a live session in class or with a PIN',
        s1: 'In Quizzes, select Host on a published quiz and choose Live quiz. You can also select Start live in a course.',
        s2: 'Under Audience, choose Open with PIN so anyone can join without an account, or choose a class so participants fill in the live join form (for example student ID and full name).',
        s3: 'Choose the question pacing (Host-paced or Self-paced) and the time per question, from 10 to 300 seconds, then select Create session.',
        s4: 'Show the lobby so participants can enter the PIN or scan the QR code. Once at least one person has joined, select Start session; select Next question to move on.',
        s5: 'Select End session, then View report to see results by participant and by question, and Export CSV. Reports are also under Activities.',
        tip: 'Pacing cannot change after the session starts, and an ended session cannot be reopened.',
      },
      homework: {
        title: 'Assign homework',
        s1: 'On the class page, select Assign to class and pick a quiz. You can also choose Assign in Host quiz.',
        s2: 'Under Assign to, choose the class or Open link, then select Assign. The class roster is fixed at that moment: people who join later do not get this assignment.',
        s3: 'The tracking page shows who has Submitted, is In progress, has Not started or is Not activated. Select Resend email for people who are not activated.',
        s4: 'When the due date comes, select Close assignment. Attempts in progress are locked with the answers given so far, and only then do students see their scores and answers. A closed assignment can still be reopened: select Reopen so students who missed it can finish.',
        s5: 'Scores go to the Gradebook on the class page, out of 10; select Export Excel (.xlsx) to download them.',
        tip: 'Each account gets one attempt with no time limit. Classail does not close assignments on a due date: tell the class the deadline and close the assignment yourself.',
      },
    },
    learner: {
      noteTitle: 'Student accounts',
      note: 'Your student account is created when your teacher imports the class list. An account you sign up for yourself can join a class right away with the code from your teacher.',
      activate: {
        title: 'Activate your account',
        s1: 'Open the email "Kích hoạt tài khoản Classail của bạn" and select the activation button. The link works for 7 days.',
        s2: 'Enter a display name and a password (at least 8 characters), then select Activate and continue. You are signed in right away.',
        s3: 'If the link has expired or was already used, enter your email on that page and select Resend activation email (up to 5 times an hour), or ask your teacher to resend it.',
        tip: "If you can't find the email, check your Spam or Promotions folder.",
      },
      joinClass: {
        title: 'Join a class with a code',
        s1: 'Under Groups, select Join with a code, enter the 6-character group code from your teacher (for example K7P2QX), then select Join group.',
        s2: 'Or scan the QR code your teacher shows in class: the code is filled in for you.',
        s3: 'Assignments appear on Home under To do, and on the group page.',
      },
      homework: {
        title: 'Do an assignment',
        s1: 'On Home, under To do, select Start, then start the assignment. All assignments also lists the ones you submitted.',
        s2: 'Each answer is saved right away. You can stop and select Continue later, even on another device. Use Previous and Next to move between questions.',
        s3: 'Select Submit. The dialog reminds you of unanswered questions; once submitted, answers cannot change.',
        tip: 'Each account gets one attempt with no time limit. If your teacher closes the assignment before you submit, it is locked with the answers you saved.',
      },
      live: {
        title: 'Join a live session',
        s1: 'On the Classail start page, enter the 6-digit PIN your teacher shows and select Join, or scan the QR code on the screen.',
        s2: 'Enter a display name (up to 16 characters), pick a character if you like, then select Join room. A class live also asks for details such as your student ID and full name; sign in first to fill them in.',
        s3: 'Answer on your device when each question appears. Results and the leaderboard appear when the session ends.',
      },
      grades: {
        title: 'See your grades',
        s1: 'Homework scores appear when your teacher closes the assignment. Under Activities, open Joined and select a submitted assignment to see the score and Review each question.',
        s2: 'On Home, select All assignments, then My grades to see your scores for each class out of 10 and your average. Items you did not take show Not taken.',
        s3: 'Live scores appear when the session ends.',
      },
    },
    account: {
      settings: {
        title: 'Settings',
        s1: 'Open the account menu (your name in the corner of the screen) and choose Settings. On a phone, tap ☰ and then Settings.',
        s2: 'Under Account, change your display name in Profile. Under Appearance, choose Light, Dark or System; under Language, choose Tiếng Việt or English.',
        s3: 'Select Change password to get a reset code and link by email (valid for 1 hour). If you forgot your password, select Forgot password? on the sign-in page.',
        s4: 'Under Privacy, select Download my data to get a JSON copy, or Delete my account. Deleting cannot be undone; your name and email are anonymized and your results stay with the class.',
      },
      report: {
        title: 'Report a quiz',
        s1: 'Open Quizzes, go to the Library tab, find the quiz, select Play solo, then select Report. You need to sign in to report.',
        s2: 'Choose a reason, add a note if needed (up to 500 characters), then select Send report. Platform admins review reports; the quiz author does not see who reported.',
      },
      contact: {
        title: 'Contact support',
        feedbackTitle: 'Feedback and contact',
        feedback:
          'Found a problem or want to suggest a change? Send it right here. No account needed.',
        private: 'For anything private, email',
        emailBefore: 'If something goes wrong or you need help, email',
        emailAfter:
          '. Include your account email, the page you were on and what happened, with a screenshot if you can. Never send your password.',
        noEmail:
          'If something goes wrong or you need help, contact your faculty or department. Never send your password to anyone.',
        learner:
          'Questions about a class, an assignment or grades: contact the teacher of that class.',
      },
    },
  },
);
