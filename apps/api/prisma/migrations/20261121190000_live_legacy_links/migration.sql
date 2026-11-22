-- Giữ kết quả live lớp cũ khi chuyển nguồn lịch sử sang linked_account_id.
-- Chỉ hồi điền tài khoản vẫn trong lớp; nếu có mã định danh thì phải khớp MSSV.
WITH candidates AS (
  SELECT p.id, p.session_id, p.account_id, m.student_id,
         row_number() OVER (PARTITION BY p.session_id, p.account_id ORDER BY p.joined_at, p.id) AS position
  FROM live_participants p
  JOIN live_sessions s ON s.id = p.session_id AND s.kind = 'CLASS'
  JOIN classes c ON c.id = s.class_id
  JOIN class_members cm ON cm.class_id = c.id AND cm.account_id = p.account_id AND cm.removed_at IS NULL
  JOIN org_members m ON m.org_id = c.org_id AND m.account_id = p.account_id
  WHERE p.linked_account_id IS NULL AND p.kicked_at IS NULL AND NOT p.match_ignored
    AND (p.identifier_value IS NULL OR p.identifier_value = m.student_id)
    AND NOT EXISTS (SELECT 1 FROM live_participants other WHERE other.session_id = p.session_id AND other.linked_account_id = p.account_id)
)
UPDATE live_participants p
SET linked_account_id = candidates.account_id, linked_student_id = candidates.student_id,
    linked_at = p.joined_at, linked_manually = false
FROM candidates WHERE candidates.id = p.id AND candidates.position = 1;
