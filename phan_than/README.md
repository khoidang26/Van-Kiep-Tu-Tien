# Nguyên Thần Thứ Hai (mod id: phan_than)

Công pháp **Nguyên Thần Thứ Hai** (`item.phan_than_vo_sac_quyet`): tâm pháp vô sắc, chiếm 1 ô kinh mạch.
Đặt lên lưới kinh mạch thì mỗi trận có thêm một **phân thân** của chính bạn đứng cùng phe, dùng chiêu và chỉ số của bạn.

## Phẩm công pháp
Địa phẩm lúc mới nhận (Sơ khuy, Nhập môn) → Thiên phẩm (Tiểu thành) → Tiên phẩm (Đại thành) → Thần phẩm (Viên mãn). Yêu cầu cảnh giới luôn là Trúc Cơ, không đổi theo phẩm.

## Sức phân thân
- Mới đặt: 25% bản thể. Tăng dần theo độ thuần thục (Sơ khuy → Đại thành) và số năm công pháp nằm trên lưới.
- **Viên mãn** (đã Đại thành và đủ số năm trên lưới): 100%, bằng bản gốc (khí huyết, pháp lực, chiêu thức).
- Số năm để Viên mãn chỉnh ở Settings → Mods → tùy chọn của mod (mặc định 100 năm; luật gốc của game là 500).

## Nút trong hộp "Phân Thân" (nút Mod góc dưới phải)
- **Nhận công pháp**: cho thẳng công pháp vào túi.
- **Tăng tiến độ**: lên một bậc mỗi lần bấm (Nhập môn → Tiểu thành → Đại thành → Viên mãn). Cần đã đặt công pháp lên lưới ít nhất một lần. Hai nút này là lối tắt, bạn muốn bỏ thì xóa hai nút trong `main.js`.

## Nhất Khí Hóa Tam Thanh (Nghịch Thiên phẩm)
- Khi công pháp đã **Viên mãn**, bấm nút **Nhất Khí Hóa Tam Thanh** trong hộp "Nguyên Thần Thứ Hai" (nút Mod góc dưới phải) để lĩnh ngộ. Công pháp lên **Nghịch Thiên phẩm**.
- Sau đó mỗi trận triệu hồi 3 nguyên thần (1 + 2 thêm). Bấm nút đó lần nữa để đổi số nguyên thần vào trận: 3 → 1 → 2 → 3.
- Tùy chọn "Sức nguyên thần thứ 2 và 3" (mặc định 100%) để giảm sức hai nguyên thần thêm.

## Cách có công pháp
- Đánh Vô Sắc Linh Ảnh (sự kiện "Bóng không màu" ở nơi hoang dã), rơi công pháp khoảng 35%.
- Để thử nhanh: dùng Dev panel của game để lấy thẳng `item.phan_than_vo_sac_quyet`.
- Sau khi có: dùng vật → lĩnh ngộ → đặt lên lưới kinh mạch.

## Cài đặt
Nén **cả thư mục** thành .zip → Settings → Mods → Install mod → bật mod → tải lại trang.
Nếu game lỗi: mở lại với `?nomods` sau địa chỉ.

## Ghi chú kỹ thuật
Phần phân thân dùng `mod.patch('core/combat/setup', 'dungCacBen', …)` (code layer, game cập nhật có thể làm hỏng).
Nên dùng bản Windows để mod ổn định. Mod là mod đổi luật nên khóa chế độ Tỉ thí.
Hằng số chỉnh nhanh nằm đầu `main.js`: `SUC_DAU`, `NAM_VIEN_MAN`.
