import { defineMessages } from '@classail/web-core/i18n';

/** Mục Tích hợp LMS trong Cài đặt (BR-44, RB-136). Tên ô, tên nút của LMS giữ tiếng Anh như trên màn hình LMS. */
export const eLms = defineMessages(
  {
    title: 'Tích hợp LMS',
    intro:
      'Đặt bài Classail thành hoạt động trong Moodle, Canvas hay LMS khác của trường. Sinh viên mở từ LMS, đóng bài thì điểm về sổ điểm LMS.',
    step: {
      declare: 'Khai báo LMS ở đây, dùng được ngay, không chờ duyệt.',
      add: 'Trong khoá học, thêm hoạt động Classail và chọn một bài của bạn.',
      open: 'Sinh viên bấm vào hoạt động, đăng nhập Classail rồi làm bài.',
    },
    seePro: 'Xem gói Cá nhân Pro',
    mine: 'LMS của tôi',
    quota: '{used}/{max} LMS của gói {plan}',
    full: 'Đã đủ {max} LMS của gói. Xoá LMS không dùng để thêm LMS khác.',
    add: 'Thêm LMS',
    empty: 'Chưa có LMS nào.',
    pausedTitle: 'Classail đang tạm tắt tích hợp LMS.',
    pausedText:
      'Bạn vẫn khai báo và sửa được. Hoạt động trên LMS mở lại được khi Classail bật tính năng này.',
    endedTitle: 'Gói Cá nhân Pro đã hết hạn.',
    endedText:
      'Hoạt động có bài đang mở vẫn chạy và gửi điểm tới khi bạn đóng bài. Muốn thêm LMS hay gắn bài mới thì cần gói Pro.',
    status: {
      on: 'Đang bật',
      off: 'Đang tắt',
      locked: 'Classail đã tắt',
      verified: 'Đã xác minh',
    },
    lockedText:
      'Đội vận hành Classail đã tắt LMS này. Liên hệ để được bật lại.',
    usage: '{users} người dùng đã nối tài khoản, {links} hoạt động',
    lastLaunch: 'Mở lần cuối {date} lúc {time}',
    neverLaunched: 'Chưa mở lần nào',
    edit: 'Sửa',
    turnOn: 'Bật',
    turnOff: 'Tắt',
    remove: 'Xoá',
    /** Tên đọc được của nút khi có nhiều LMS. */
    actionFor: '{action} {name}',
    address: {
      title: 'Địa chỉ của Classail',
      text: 'Dán vào trang cấu hình công cụ của LMS. Public keyset URL là của riêng bạn.',
      launchUrl: 'Tool URL và Redirection URI',
      loginUrl: 'Initiate login URL',
      jwksUrl: 'Public keyset URL',
      copy: 'Sao chép {name}',
      copied: 'Đã sao chép {name}',
      copyFailed: 'Trình duyệt chặn sao chép. Hãy chọn địa chỉ rồi chép tay.',
      missing: 'Máy chủ chưa có địa chỉ này. Liên hệ đội vận hành Classail.',
    },
    guide: {
      title: '1. Thêm Classail vào LMS',
      tabs: 'Loại LMS',
      MOODLE: 'Moodle',
      CANVAS: 'Canvas',
      OTHER: 'LMS khác',
      /** Chữ giữa hai dấu ** là tên nút, tên ô trên LMS. */
      moodle1:
        'Trong khoá học, mở **More, LTI External tools** rồi bấm **Add tool**.',
      moodle2:
        'Chọn LTI version **LTI 1.3**, Public key type **Keyset URL**, dán ba địa chỉ dưới đây.',
      moodle3:
        'Bật **Supports Deep Linking**, chọn mở ở **New window**. Ở Services chọn **Use this service for grade sync only**; ở Privacy chọn gửi tên, email và nhận điểm **Always**.',
      moodle4:
        'Lưu, rồi bấm **View configuration details** để lấy các giá trị ở bước 2.',
      canvas1:
        'Nhờ quản trị Canvas mở **Admin, Developer Keys** rồi thêm một **LTI Key**, Method **Manual Entry**.',
      canvas2:
        'Dán ba địa chỉ dưới đây: Tool URL vào **Target Link URI** và **Redirect URIs**, Initiate login URL vào **OpenID Connect Initiation Url**, Public keyset URL vào **Public JWK URL**.',
      canvas3:
        'Bật các quyền gửi điểm ở **LTI Advantage Services**, Privacy Level **Public**, vị trí **Assignment Selection**, rồi bật key.',
      canvas4:
        'Trong khoá học, thêm ứng dụng bằng Client ID. Client ID là số của key, Deployment ID nằm ở menu của ứng dụng.',
      canvasNote:
        'Các bước theo tài liệu của Canvas, Classail chưa thử trên Canvas thật. Tên ô có khác thì theo màn hình của trường.',
      other1:
        'Thêm một công cụ ngoài kiểu **LTI 1.3** và dán ba địa chỉ dưới đây.',
      other2:
        'Bật **Deep Linking** để chọn bài và **Assignment and Grade Services** để nhận điểm.',
      other3:
        'Lưu, rồi mở trang cấu hình của công cụ để lấy các giá trị ở bước 2.',
    },
    form: {
      title: '2. Chép giá trị của LMS về đây',
      editTitle: 'Sửa {name}',
      name: 'Tên hiện với sinh viên',
      namePlaceholder: 'Moodle Khoa CNTT',
      issuer: 'Platform ID',
      issuerEditHint: 'Đổi Platform ID thì mọi tài khoản đã nối phải nối lại.',
      verifiedHint:
        'LMS này đã được xác minh. Sửa địa chỉ hay mã thì cần đội vận hành xác minh lại.',
      clientId: 'Client ID',
      deploymentIds: 'Deployment ID',
      deploymentHint: 'Nhiều mã thì cách nhau bằng dấu phẩy.',
      jwksUrl: 'Public keyset URL',
      tokenUrl: 'Access token URL',
      authUrl: 'Authentication request URL',
      cancel: 'Huỷ',
      save: 'Lưu',
      saving: 'Đang lưu…',
    },
    error: {
      name: 'Nhập tên để sinh viên nhận ra LMS.',
      nameLong: 'Tên tối đa {max} ký tự.',
      url: 'Địa chỉ phải bắt đầu bằng https:// và mở được từ Internet.',
      clientId: 'Nhập Client ID mà LMS cấp.',
      deployment: 'Nhập ít nhất một Deployment ID.',
      deploymentMany: 'Tối đa {max} Deployment ID.',
      long: 'Tối đa {max} ký tự.',
      exists:
        'Cặp Platform ID và Client ID này đã được khai báo. Tạo công cụ mới trên LMS để có Client ID khác.',
      save: 'Chưa lưu được LMS.',
      remove: 'Chưa xoá được LMS.',
    },
    toast: {
      added: 'Đã thêm {name}',
      saved: 'Đã lưu {name}',
      on: 'Đã bật {name}',
      off: 'Đã tắt {name}',
      removed: 'Đã xoá {name}',
    },
    confirm: {
      title: 'Xoá {name}?',
      text: 'Hoạt động Classail trên LMS này sẽ không mở được nữa và điểm thôi gửi về. Chỉ muốn tạm dừng thì bấm Tắt.',
      relink:
        'Khai báo lại sau này thì {users} người dùng phải nối lại tài khoản.',
      remove: 'Xoá LMS',
    },
  },
  {
    title: 'LMS integration',
    intro:
      "Add Classail assignments as activities in Moodle, Canvas or your school's LMS. Students open them from the LMS, and grades go to the LMS gradebook when you close the assignment.",
    step: {
      declare: 'Add your LMS here. It works right away, with no approval.',
      add: 'In your course, add a Classail activity and pick one of your assignments.',
      open: 'Students open the activity, sign in to Classail and do the assignment.',
    },
    seePro: 'View the Personal Pro plan',
    mine: 'My LMSs',
    quota: '{used}/{max} LMSs on the {plan} plan',
    full: "You've reached the {max} LMSs on your plan. Delete one you don't use to add another.",
    add: 'Add LMS',
    empty: 'No LMS yet.',
    pausedTitle: 'Classail has paused the LMS integration.',
    pausedText:
      'You can still add and edit. Activities on your LMS will open again once Classail turns this back on.',
    endedTitle: 'Your Personal Pro plan has ended.',
    endedText:
      'Activities with open assignments keep working and send grades until you close them. You need Pro to add an LMS or attach new assignments.',
    status: {
      on: 'On',
      off: 'Off',
      locked: 'Turned off by Classail',
      verified: 'Verified',
    },
    lockedText:
      'The Classail team turned this LMS off. Contact us to turn it back on.',
    usage: '{users} linked users, {links} activities',
    lastLaunch: 'Last opened {date} at {time}',
    neverLaunched: 'Not opened yet',
    edit: 'Edit',
    turnOn: 'Turn on',
    turnOff: 'Turn off',
    remove: 'Delete',
    actionFor: '{action} {name}',
    address: {
      title: 'Classail addresses',
      text: "Paste these into your LMS's tool settings. The Public keyset URL is yours alone.",
      launchUrl: 'Tool URL and Redirection URI',
      loginUrl: 'Initiate login URL',
      jwksUrl: 'Public keyset URL',
      copy: 'Copy {name}',
      copied: 'Copied {name}',
      copyFailed:
        'Your browser blocked copying. Select the address and copy it yourself.',
      missing:
        "The server doesn't have this address yet. Contact the Classail team.",
    },
    guide: {
      title: '1. Add Classail to your LMS',
      tabs: 'LMS type',
      MOODLE: 'Moodle',
      CANVAS: 'Canvas',
      OTHER: 'Other LMS',
      moodle1:
        'In your course, open **More, LTI External tools** and select **Add tool**.',
      moodle2:
        'Set LTI version to **LTI 1.3** and Public key type to **Keyset URL**, then paste the three addresses below.',
      moodle3:
        'Turn on **Supports Deep Linking** and set it to open in a **New window**. Under Services, choose **Use this service for grade sync only**; under Privacy, set name, email and grades to **Always**.',
      moodle4:
        'Save, then select **View configuration details** to get the values for step 2.',
      canvas1:
        'Ask your Canvas admin to open **Admin, Developer Keys** and add an **LTI Key** with Method **Manual Entry**.',
      canvas2:
        'Paste the three addresses below: Tool URL into **Target Link URI** and **Redirect URIs**, Initiate login URL into **OpenID Connect Initiation Url**, Public keyset URL into **Public JWK URL**.',
      canvas3:
        'Turn on the grade scopes under **LTI Advantage Services**, set Privacy Level to **Public** and placement to **Assignment Selection**, then turn the key on.',
      canvas4:
        "In your course, add the app by Client ID. The Client ID is the key's number; the Deployment ID is in the app's menu.",
      canvasNote:
        "Based on Canvas documentation; we haven't tried it on a live Canvas. If a label differs, follow your school's screen.",
      other1:
        'Add an external tool of type **LTI 1.3** and paste the three addresses below.',
      other2:
        'Turn on **Deep Linking** to pick assignments and **Assignment and Grade Services** to receive grades.',
      other3:
        "Save, then open the tool's configuration page to get the values for step 2.",
    },
    form: {
      title: '2. Copy the LMS values here',
      editTitle: 'Edit {name}',
      name: 'Name students see',
      namePlaceholder: 'IT Faculty Moodle',
      issuer: 'Platform ID',
      issuerEditHint:
        'If you change the Platform ID, every linked account has to link again.',
      verifiedHint:
        'This LMS is verified. If you change an address or ID, the Classail team has to verify it again.',
      clientId: 'Client ID',
      deploymentIds: 'Deployment ID',
      deploymentHint: 'Separate several IDs with commas.',
      jwksUrl: 'Public keyset URL',
      tokenUrl: 'Access token URL',
      authUrl: 'Authentication request URL',
      cancel: 'Cancel',
      save: 'Save',
      saving: 'Saving…',
    },
    error: {
      name: 'Enter a name students will recognise.',
      nameLong: 'Use at most {max} characters.',
      url: 'The address must start with https:// and be reachable from the Internet.',
      clientId: 'Enter the Client ID from your LMS.',
      deployment: 'Enter at least one Deployment ID.',
      deploymentMany: 'Use at most {max} Deployment IDs.',
      long: 'Use at most {max} characters.',
      exists:
        'This Platform ID and Client ID pair is already in use. Create a new tool on your LMS to get another Client ID.',
      save: "Couldn't save the LMS.",
      remove: "Couldn't delete the LMS.",
    },
    toast: {
      added: 'Added {name}',
      saved: 'Saved {name}',
      on: 'Turned on {name}',
      off: 'Turned off {name}',
      removed: 'Deleted {name}',
    },
    confirm: {
      title: 'Delete {name}?',
      text: 'Classail activities on this LMS will stop opening and grades will no longer be sent. To pause it, use Turn off instead.',
      relink:
        'If you add it back later, {users} users will have to link again.',
      remove: 'Delete LMS',
    },
  },
);
