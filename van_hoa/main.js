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

  // Khung "Lợi" của thể chất do game tự sinh từ danh sách chỉ số và không có dòng cho tỉ lệ đột phá,
  // nên mod chèn thêm một dòng chữ vào khung đó (chỉ để hiển thị; phần cộng thật làm ở boot).
  ready(tt, mod) {
    const DONG = 'Tỉ lệ đột phá';
    const xuLy = (root) => {
      if (!root || root.nodeType !== 1 || root.querySelector?.('[data-van-hoa-dp]')) return;
      const text = root.textContent ?? '';
      if (!text.includes('Vạn Hóa Tiên Đan') || !text.includes('Chiêu trúng')) return;
      // phần tử sâu nhất chứa chữ "Chiêu trúng"
      let el = root;
      for (let again = true; again;) {
        again = false;
        for (const c of el.children) { if ((c.textContent ?? '').includes('Chiêu trúng')) { el = c; again = true; break; } }
      }
      const moi = document.createElement('span');
      moi.setAttribute('data-van-hoa-dp', '1');
      const b = document.createElement('b');
      b.textContent = '+15%';
      moi.append(`${DONG} `, b, '.');
      if ((el.textContent ?? '').trim().length < 120 && el.parentElement) {
        // mỗi dòng là một phần tử riêng: thêm một dòng ngay sau dòng "Chiêu trúng"
        const dong = el.cloneNode(false);
        dong.style.display = 'block'; // dòng gốc có thể là phần tử nội tuyến: ép xuống dòng
        dong.append(moi);
        el.after(dong);
      } else {
        el.append(document.createElement('br'), moi); // cả khối là một phần tử: thêm xuống dòng rồi dòng mới
      }
    };
    let raf = 0;
    const cho = new Set();
    new MutationObserver((ds) => {
      for (const d of ds) for (const n of d.addedNodes) if (n.nodeType === 1) cho.add(n);
      if (raf || !cho.size) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const ds2 = [...cho]; cho.clear();
        for (const n of ds2) { try { xuLy(n); } catch (e) { mod.log('chèn dòng đột phá lỗi', e); } }
      });
    }).observe(document.body, { childList: true, subtree: true });
  },
});
