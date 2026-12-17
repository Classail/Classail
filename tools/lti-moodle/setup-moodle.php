<?php
// Tích hợp LTI 1.3 Classail ↔ Moodle (ADR-0013). Dựng sẵn Moodle Docker để thử và demo, thay cho bấm tay trên giao diện:
// - mở cURL tới máy chủ (chỉ máy dev) để Moodle gọi được JWKS của Classail;
// - tạo khoá học CSC10004, giảng viên ha.nt, sinh viên minh.tran, trang.lt (email trùng tài khoản mẫu của db-seed) và
//   lan.pham (email @fit.hcmus.edu.vn, chưa có tài khoản Classail: thử luồng tạo tài khoản từ Moodle);
// - đăng ký Classail là External tool LTI 1.3 (bảng ở docs/research/lti-moodle.md mục 2.2), bật Deep Linking;
// - có --assignment: thêm (hoặc sửa) hoạt động trong khoá học, custom parameter classail_assignment, điểm tối đa 10;
// - có --reset (clip demo): xoá mọi hoạt động External tool trong khoá học và điểm của chúng, tắt user tour.
// In ra cấu hình Moodle để khai báo trong trang quản trị Classail (LTI_PLATFORM_JSON). Chạy lại được (sửa thay vì tạo trùng).
//
// Chạy trong container webserver của moodle-docker (hướng dẫn: tools/lti-moodle/README.md):
//   php classail-setup-moodle.php --password=<mật khẩu người dùng Moodle> [--assignment=<uuid>]
// Bản song song trên Render (API HTTPS): thêm tool thứ hai, không đụng tool "Classail" trỏ vào máy:
//   php classail-setup-moodle.php --password=… --tool-name="Classail staging" --api=https://<api> --api-internal=https://<api>

define('CLI_SCRIPT', true);
require('/var/www/html/config.php');
require_once($CFG->libdir . '/clilib.php');
require_once($CFG->dirroot . '/course/lib.php');
require_once($CFG->dirroot . '/course/modlib.php');
require_once($CFG->dirroot . '/mod/lti/locallib.php');

[$options] = cli_get_params([
    'password' => '',
    'assignment' => '',
    'api' => 'http://localhost:3333',
    'api-internal' => 'http://host.docker.internal:3333',
    'web' => 'http://localhost:3000',
    'tool-name' => 'Classail',
    'reset' => false,
    'help' => false,
], ['h' => 'help']);

if ($options['help'] || $options['password'] === '') {
    cli_writeln('php classail-setup-moodle.php --password=<mật khẩu người dùng> [--assignment=<uuid>] ' .
        '[--api=http://localhost:3333] [--api-internal=http://host.docker.internal:3333] [--web=http://localhost:3000] ' .
        '[--tool-name=Classail] [--reset]');
    exit($options['help'] ? 0 : 1);
}

\core\session\manager::set_user(get_admin());
$api = rtrim($options['api'], '/');
$apiinternal = rtrim($options['api-internal'], '/');
$web = rtrim($options['web'], '/');
$toolname = $options['tool-name'];

// 1. Chỉ máy dev: Moodle mặc định chặn dải IP riêng và cổng khác 80, 443; host.docker.internal:3333 nằm trong đó.
set_config('curlsecurityblockedhosts', '');
set_config('curlsecurityallowedport', '');

// 2. Người dùng: email trùng tài khoản mẫu HCMUS (apps/api/README.md). ID number là MSSV giả (seed chưa có MSSV).
$people = [
    ['ha.nt', 'ha.nt@hcmus.edu.vn', 'Thu Hà', 'Nguyễn', '', 'editingteacher'],
    ['minh.tran', 'minh.tran@hcmus.edu.vn', 'Minh', 'Trần', '23127001', 'student'],
    ['trang.lt', 'trang.lt@hcmus.edu.vn', 'Thu Trang', 'Lê', '23127002', 'student'],
    // Tên miền con, chưa có tài khoản Classail: launch đầu tiên tạo tài khoản (khi API có Supabase).
    ['lan.pham', 'lan.pham@fit.hcmus.edu.vn', 'Lan', 'Phạm', '23127003', 'student'],
];
$userids = [];
foreach ($people as [$username, $email, $first, $last, $idnumber]) {
    $user = $DB->get_record('user', ['username' => $username, 'mnethostid' => $CFG->mnet_localhost_id]);
    $data = (object) [
        'username' => $username, 'email' => $email, 'firstname' => $first, 'lastname' => $last,
        'idnumber' => $idnumber, 'auth' => 'manual', 'confirmed' => 1, 'lang' => 'en',
        'mnethostid' => $CFG->mnet_localhost_id, 'password' => $options['password'],
    ];
    if ($user) {
        $data->id = $user->id;
        \core\user::update_user($data, true, false);
        $userids[$username] = $user->id;
    } else {
        $userids[$username] = \core\user::create_user($data, true, false);
    }
}

// 3. Khoá học CSC10004.
$course = $DB->get_record('course', ['shortname' => 'CSC10004']);
if (!$course) {
    $course = create_course((object) [
        'fullname' => 'Cấu trúc dữ liệu và giải thuật',
        'shortname' => 'CSC10004',
        'idnumber' => 'CSC10004',
        'category' => core_course_category::get_default()->id,
        'format' => 'topics',
        'numsections' => 2,
        'summary' => 'Khoá học thử tích hợp Classail qua LTI 1.3 (HCMUS).',
    ]);
}

// Tên khoá học và chương cho clip (khoá học tạo từ bản cũ vẫn được sửa theo).
$DB->set_field('course', 'fullname', 'Cấu trúc dữ liệu và giải thuật', ['id' => $course->id]);
foreach ([1 => 'Chương 3 · Ngăn xếp và hàng đợi', 2 => 'Chương 4 · Cây nhị phân tìm kiếm'] as $num => $name) {
    $section = $DB->get_record('course_sections', ['course' => $course->id, 'section' => $num]);
    if ($section && $section->name !== $name) {
        course_update_section($course, $section, ['name' => $name]);
    }
}

// 4. Ghi danh thủ công: ha.nt là giảng viên (Instructor trong launch), hai sinh viên (Learner).
$manual = enrol_get_plugin('manual');
$instance = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'manual'], '*', MUST_EXIST);
foreach ($people as [$username, , , , , $role]) {
    $roleid = $DB->get_field('role', 'id', ['shortname' => $role], MUST_EXIST);
    $manual->enrol_user($instance, $userids[$username], $roleid);
}

// 5. Đăng ký Classail: External tool LTI 1.3, keyset URL, AGS "grade sync only", chia sẻ tên và email, nhận điểm.
$config = (object) [
    'lti_typename' => $toolname,
    'lti_description' => 'Bài kiểm tra và quiz trên Classail; điểm thang 10 tự về sổ điểm khi giảng viên đóng bài.',
    'lti_toolurl' => "{$api}/api/v1/lti/launch",
    'lti_ltiversion' => LTI_VERSION_1P3,
    // Biểu tượng ở hộp chọn hoạt động và trang khoá học; Moodle tự xếp https vào secureicon.
    ($web !== '' && str_starts_with($web, 'https://') ? 'lti_secureicon' : 'lti_icon') => "{$web}/brand/logo-boat-round.svg",
    'lti_keytype' => LTI_JWK_KEYSET,
    // Moodle trong container gọi JWKS qua host.docker.internal; trình duyệt dùng localhost.
    'lti_publickeyset' => "{$apiinternal}/api/v1/lti/jwks",
    'lti_initiatelogin' => "{$api}/api/v1/lti/login",
    'lti_redirectionuris' => "{$api}/api/v1/lti/launch",
    'lti_coursevisible' => LTI_COURSEVISIBLE_ACTIVITYCHOOSER,
    'lti_launchcontainer' => LTI_LAUNCH_CONTAINER_WINDOW,
    'lti_sendname' => LTI_SETTING_ALWAYS,
    'lti_sendemailaddr' => LTI_SETTING_ALWAYS,
    'lti_acceptgrades' => LTI_SETTING_ALWAYS,
    // Deep Linking: giảng viên bấm "Chọn nội dung" khi thêm hoạt động để chọn bài Classail (không cần gõ assignment_id).
    'lti_contentitem' => 1,
    'lti_toolurl_ContentItemSelectionRequest' => "{$api}/api/v1/lti/launch",
    'lti_forcessl' => 0,
    'ltiservice_gradesynchronization' => 1,
    'ltiservice_memberships' => 0,
    'ltiservice_toolsettings' => 0,
];
$type = $DB->get_record('lti_types', ['name' => $toolname, 'course' => SITEID]);
if ($type) {
    $type->state = LTI_TOOL_STATE_CONFIGURED;
    lti_update_type($type, $config);
    $typeid = $type->id;
} else {
    $typeid = lti_add_type((object) ['state' => LTI_TOOL_STATE_CONFIGURED], $config);
}
$type = $DB->get_record('lti_types', ['id' => $typeid], '*', MUST_EXIST);

// Clip demo: khoá học không còn hoạt động Classail nào để quay cảnh thêm bằng Deep Linking; xoá cả cột điểm của chúng.
// User tour (hộp "Welcome" ở lần vào đầu) che màn hình khi quay nên tắt hết.
if ($options['reset']) {
    $ltimodule = $DB->get_field('modules', 'id', ['name' => 'lti'], MUST_EXIST);
    foreach ($DB->get_records('course_modules', ['course' => $course->id, 'module' => $ltimodule]) as $cm) {
        course_delete_module($cm->id);
    }
    rebuild_course_cache($course->id, true);
    $DB->set_field('tool_usertours_tours', 'enabled', 0);
    \tool_usertours\cache::notify_tour_change();
    // Chấm đỏ ở chuông thông báo của người dùng thử (thông báo hệ thống lúc tạo tài khoản, ghi danh).
    [$insql, $params] = $DB->get_in_or_equal(array_values($userids));
    $DB->execute("UPDATE {notifications} SET timeread = ? WHERE timeread IS NULL AND useridto $insql",
        array_merge([time()], $params));
    cli_writeln('Đã xoá hoạt động External tool trong khoá học, tắt user tour, đánh dấu đã đọc thông báo.');
}

// 6. Hoạt động Classail trong khoá học, chọn bài bằng custom parameter (thay Deep Linking).
if ($options['assignment'] !== '') {
    $custom = 'classail_assignment=' . $options['assignment'];
    $lti = $DB->get_record('lti', ['course' => $course->id, 'typeid' => $typeid]);
    if ($lti) {
        $DB->set_field('lti', 'instructorcustomparameters', $custom, ['id' => $lti->id]);
        rebuild_course_cache($course->id, true);
        cli_writeln("Đã sửa hoạt động Classail (lti id {$lti->id}): {$custom}");
    } else {
        $module = (object) [
            'modulename' => 'lti',
            'course' => $course->id,
            'section' => 1,
            'visible' => 1,
            'name' => "{$toolname} · Bài kiểm tra CSC10004",
            'introeditor' => ['text' => 'Làm bài trên Classail; điểm thang 10 về sổ điểm khi giảng viên đóng bài.',
                'format' => FORMAT_HTML, 'itemid' => 0],
            'showdescription' => 1,
            'typeid' => $typeid,
            'toolurl' => '',
            'instructorcustomparameters' => $custom,
            'launchcontainer' => LTI_LAUNCH_CONTAINER_WINDOW,
            'grade' => 10,
            'instructorchoicesendname' => LTI_SETTING_ALWAYS,
            'instructorchoicesendemailaddr' => LTI_SETTING_ALWAYS,
            'instructorchoiceacceptgrades' => LTI_SETTING_ALWAYS,
        ];
        $created = create_module($module);
        cli_writeln("Đã tạo hoạt động Classail (cmid {$created->coursemodule}): {$custom}");
    }
}

$wwwroot = $CFG->wwwroot;
cli_writeln('');
cli_writeln("Khoá học: {$wwwroot}/course/view.php?id={$course->id}");
cli_writeln('Khai báo Moodle này trong trang quản trị Classail (Hệ thống > Tích hợp LMS > Thêm LMS), hoặc POST body dưới');
cli_writeln('tới /api/v1/platform-admin/lti/platforms (apps/api/http/lti.http):');
cli_writeln("LTI_CLIENT_ID={$type->clientid}");
cli_writeln("LTI_DEPLOYMENT_ID={$typeid}");
cli_writeln('LTI_PLATFORM_JSON=' . json_encode([
    'name' => $toolname === 'Classail' ? 'Moodle HCMUS (Docker)' : "Moodle ({$toolname})",
    'vendor' => 'MOODLE',
    'issuer' => $wwwroot,
    'clientId' => $type->clientid,
    'deploymentIds' => [(string) $typeid],
    'authUrl' => "{$wwwroot}/mod/lti/auth.php",
    'tokenUrl' => "{$wwwroot}/mod/lti/token.php",
    'jwksUrl' => "{$wwwroot}/mod/lti/certs.php",
    'emailDomains' => ['hcmus.edu.vn'],
], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
cli_writeln('');
cli_writeln('Biến môi trường của API (khoá của Classail, không phải của Moodle):');
cli_writeln("LTI_TOOL_URL={$api}/api/v1/lti/launch");
