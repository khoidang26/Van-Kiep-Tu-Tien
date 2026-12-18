// Logic thuần của mod (không đụng game): điểm, trần chỉ số, tiến phẩm, chi phí, dựng patch.
export const LINEAGE_ID = 'item.hop_cong_phap_vo_danh_quyet';

// Đơn vị cộng của 1 điểm và nhãn hiển thị. Khóa `chi_so.x` nằm trong bi_dong.chi_so.
export const STATS = [
  { key: 'phap_luc', label: 'Pháp lực', unit: 0.0025, dec: 4 },
  { key: 'toc_do', label: 'Tốc độ', unit: 0.02, dec: 3 },
  { key: 'khi_huyet', label: 'Khí huyết', unit: 0.005, dec: 4 },
  { key: 'ho_the', label: 'Hộ thể', unit: 0.002, dec: 4 },
  { key: 'khang_tam_ma', label: 'Kháng tâm ma', unit: 0.003, dec: 4 },
  { key: 'dot_pha', label: 'Đột phá', unit: 0.002, dec: 4 },
  { key: 'an_tuc', label: 'Ẩn tức', unit: 1, dec: 0 },
  { key: 'chi_so.than_thuc', label: 'Thần thức', unit: 0.1, dec: 2 },
  { key: 'chi_so.ngo_tinh', label: 'Ngộ tính', unit: 0.1, dec: 2 },
  { key: 'chi_so.khi_van', label: 'Khí vận', unit: 0.1, dec: 2 },
  { key: 'chi_so.than_phap', label: 'Thân pháp', unit: 0.1, dec: 2 },
  { key: 'chi_so.can_cot', label: 'Căn cốt', unit: 0.1, dec: 2 },
  { key: 'chi_so.dao_tam', label: 'Đạo tâm', unit: 0.1, dec: 2 },
];
export const STAT_BY_KEY = Object.fromEntries(STATS.map((s) => [s.key, s]));

export const MAX_GRADE = 8;
// Số lần gộp cần (công pháp từ phẩm hiện tại trở lên) trước khi được lên phẩm g+1, chỉ số g-1. Phẩm 1..6.
export const LAN_CAN = [2, 3, 4, 5, 6, 8];
export const PHAM_THAN = 7; // thần phẩm: lên Nghịch Thiên theo luật riêng
export const SO_BAN_NGHICH_THIEN = 9; // cần gộp một lúc đủ chừng này công pháp từ thần phẩm trở lên
export const NAM_NGHICH_THIEN = 50; // và lĩnh ngộ chừng này năm
// Linh lực theo phẩm (theo trung vị công pháp gốc của game).
export const LINH_LUC = [0.5, 1, 1.75, 2.75, 4, 5.5, 7.5, 7.8];

export const diemCua = (pham) => 2 * Math.max(1, Math.floor(pham || 1)); // điểm một công pháp bị gộp cho
export const lanCan = (pham) => (pham >= 1 && pham <= LAN_CAN.length ? LAN_CAN[pham - 1] : 0);
export const chiPhi = (pham, heSo = 1) => Math.round(50 * 3 ** (Math.max(pham, 1) - 1) * heSo);
const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

/** Lấy giá trị một khóa trong bi_dong: `chi_so.x` hoặc khóa thường. */
export function getStat(biDong, key) {
  if (!biDong) return 0;
  if (key.startsWith('chi_so.')) return Number(biDong.chi_so?.[key.slice(7)] ?? 0) || 0;
  const v = biDong[key];
  return typeof v === 'number' ? v : 0;
}

/**
 * Trần mỗi chỉ số ở phẩm `pham`: lớn nhất mà một công pháp gốc của game từ phẩm đó trở xuống từng có.
 * `items` = [{ pham, biDong }] của mọi công pháp trong nội dung (đã bỏ công pháp của mod này).
 */
export function tinhTran(items, pham) {
  const cap = {};
  for (const s of STATS) cap[s.key] = 0;
  for (const it of items) {
    if (it.pham > pham) continue;
    for (const s of STATS) cap[s.key] = Math.max(cap[s.key], getStat(it.biDong, s.key));
  }
  return cap;
}

/** Số điểm tối đa nhét được vào chỉ số `key` ở phẩm này. */
export const diemToiDa = (cap, key) => Math.floor(cap[key] / STAT_BY_KEY[key].unit + 1e-9);

/** Dựng bi_dong từ tổng điểm đã chia, kẹp theo trần. */
export function dungBiDong(pts, cap) {
  const out = {};
  const chiSo = {};
  for (const s of STATS) {
    const p = pts[s.key] ?? 0;
    if (p <= 0) continue;
    const v = round(Math.min(p * s.unit, cap[s.key]), s.dec);
    if (v <= 0) continue;
    if (s.key.startsWith('chi_so.')) chiSo[s.key.slice(7)] = v;
    else out[s.key] = v;
  }
  if (Object.keys(chiSo).length) out.chi_so = chiSo;
  return out;
}

/**
 * Luật một lần gộp. `mats` = [{ pham, n }] các công pháp đem gộp.
 *  - Không gộp công pháp thấp hơn phẩm hiện tại.
 *  - Phẩm 1..6: đủ số lần gộp (LAN_CAN) rồi, lần gộp có ít nhất một công pháp trên phẩm hiện tại một bậc (phẩm + 1 trở lên) thì lên phẩm.
 *  - Thần phẩm (7) → Nghịch Thiên (8): một lần gộp đủ 9 công pháp từ thần phẩm trở lên, tốn 50 năm lĩnh ngộ.
 * Trả { loi } hoặc { pham, lan, nam, len }.
 */
export function xetGop({ pham, lan, phamToiDa, mats }) {
  const max = Math.min(Math.max(phamToiDa, 1), MAX_GRADE);
  let tong = 0;
  for (const m of mats) {
    if (!(m.n > 0)) continue;
    if (m.pham < pham) return { loi: `Không gộp được công pháp thấp hơn phẩm hiện tại (phẩm ${m.pham} < phẩm ${pham})` };
    tong += m.n;
  }
  const giu = { pham, lan: lan + 1, nam: 0, len: false };
  if (pham >= max) return giu;
  if (pham === PHAM_THAN) {
    return tong >= SO_BAN_NGHICH_THIEN ? { pham: pham + 1, lan: 0, nam: NAM_NGHICH_THIEN, len: true } : giu;
  }
  const coCao = mats.some((m) => m.n > 0 && m.pham >= pham + 1);
  if (lan >= lanCan(pham) && coCao) return { pham: pham + 1, lan: 0, nam: 0, len: true };
  return giu;
}

/** Điều kiện lên phẩm kế, để hiện cho người chơi. */
export function moTaYeuCau(pham, lan, phamToiDa) {
  const max = Math.min(Math.max(phamToiDa, 1), MAX_GRADE);
  if (pham >= max) return 'Đã tới phẩm tối đa.';
  if (pham === PHAM_THAN) return `Lên Nghịch Thiên: gộp một lần đủ ${SO_BAN_NGHICH_THIEN} công pháp từ thần phẩm trở lên và lĩnh ngộ ${NAM_NGHICH_THIEN} năm.`;
  const can = lanCan(pham);
  if (lan < can) return `Lên phẩm kế: còn ${can - lan} lần gộp công pháp từ phẩm ${pham} trở lên, rồi gộp thêm 1 công pháp từ phẩm ${pham + 1} trở lên.`;
  return `Đủ số lần gộp. Gộp thêm 1 công pháp từ phẩm ${pham + 1} trở lên để lên phẩm.`;
}

/**
 * Kiểm tra phần điểm người chơi chia thêm.
 * Trả chuỗi lỗi (tiếng Việt) hoặc undefined nếu hợp lệ.
 */
export function kiemTraChia(them, daCo, cap, khaDung) {
  let tong = 0;
  for (const [k, raw] of Object.entries(them)) {
    if (!STAT_BY_KEY[k]) return `Chỉ số lạ: ${k}`;
    if (!Number.isInteger(raw) || raw < 0) return `Điểm của ${STAT_BY_KEY[k].label} phải là số nguyên không âm`;
    tong += raw;
    const toiDa = diemToiDa(cap, k);
    if ((daCo[k] ?? 0) + raw > toiDa) {
      return `${STAT_BY_KEY[k].label} đã chạm trần phẩm này (${Math.max(0, toiDa - (daCo[k] ?? 0))} điểm còn nhận được)`;
    }
  }
  if (tong > khaDung) return `Chia ${tong} điểm nhưng chỉ có ${khaDung}`;
  return undefined;
}

export const gopDiem = (daCo, them) => {
  const out = { ...daCo };
  for (const [k, v] of Object.entries(them)) if (v > 0) out[k] = (out[k] ?? 0) + v;
  return out;
};

/** Giá bán: trung vị `gia` của công pháp gốc cùng phẩm, thiếu thì ước lượng. */
export function giaBan(items, pham) {
  const g = items.filter((it) => it.pham === pham && it.gia > 0).map((it) => it.gia).sort((a, b) => a - b);
  if (g.length) return g[Math.floor(g.length / 2)];
  return Math.round(10 * 4 ** (pham - 1));
}

export function dungPatch({ ten, pham, lan, tongLan, gia, pts, cap }) {
  return {
    ten,
    pham_cap: pham,
    gia,
    linh_luc: LINH_LUC[Math.min(pham, MAX_GRADE) - 1],
    bi_dong: dungBiDong(pts, cap),
    mo_ta: `Công pháp hợp nhất từ Vô Danh Quyết qua ${tongLan} lần gộp${pham < MAX_GRADE ? ` (tiến độ lên phẩm kế: ${lan}/${lanCan(pham) || '–'})` : ''}. Mỗi chỉ số do chính chủ nhân chọn.`,
  };
}
