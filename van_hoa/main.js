// Mod "Vạn Hóa Tiên Thể" (id van_hoa): thể chất the_chat.van_hoa_tien_the (xem content/player/the_chat.yaml).
// Thể chất không có khóa riêng cho tỉ lệ đột phá nên cộng +15% qua luật breakthroughChance.
const THE_CHAT = 'van_hoa_tien_the';
const CONG_DOT_PHA = 0.15;

(window.tuTienMods ??= []).push({
  id: 'van_hoa', // phải trùng id trong mod.yaml
  boot(tt, mod) {
    mod.modify('breakthroughChance', ({ value }) => {
      try {
        const nv = tt.state().run?.nhanVat;
        if (!nv || !String(nv.theChat ?? '').endsWith(THE_CHAT)) return value;
        return Math.min(1, Math.max(0, value + CONG_DOT_PHA));
      } catch {
        return value;
      }
    });
  },
});
