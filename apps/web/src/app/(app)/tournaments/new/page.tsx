/** Tạo giải: chỉ quản trị tổ chức và giảng viên (RB-111, SCRUM-385); người khác sang trang Không có quyền. */
import TournamentCreate from '@/screens/tournaments/TournamentCreate';
import { RequireTournamentCreator } from '@/screens/tournaments/common';

export default function Page() {
  return (
    <RequireTournamentCreator>
      <TournamentCreate />
    </RequireTournamentCreator>
  );
}
