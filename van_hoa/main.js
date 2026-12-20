// Mod "Vạn Hóa Tiên Thể" (id van_hoa): thể chất the_chat.van_hoa_tien_the (xem content/player/the_chat.yaml).
// Thể chất không có khóa riêng cho tỉ lệ đột phá nên cộng +15% qua luật breakthroughChance.
const THE_CHAT = 'van_hoa_tien_the';
const CONG_DOT_PHA = 0.15;

(window.tuTienMods ??= []).push({
  id: 'van_hoa', // phải trùng id trong mod.yaml
  boot(tt, mod) {
    // Phẩm chất đột phá +1 bậc (Hạ → Trung → Thượng → Hoàn Mỹ, tối đa Hoàn Mỹ). Game không có khóa này cho thể chất nên
    // sau mỗi lần đột phá đại cảnh giới thành công (sự kiện `breakthrough`), mod nâng một bậc phẩm chất của cảnh giới vừa đạt.
    const BAC = ['ha', 'trung', 'thuong', 'hoan_my'];
    mod.addAction('nang_pham', (ctx, args, h) => {
      const nv = ctx.run?.nhanVat;
      if (!nv || !String(nv.theChat ?? '').endsWith(THE_CHAT)) return 'khong_tick';
      const cg = nv.canhGioi;
      const d = h.data() ?? {};
      if (d[cg]) return 'khong_tick'; // cảnh giới này đã nâng rồi
      if (!(cg >= 2)) return 'khong_tick'; // phẩm chất đột phá tính từ Trúc Cơ
      const i = BAC.indexOf(nv.phamChat?.[cg] ?? 'trung'); // không ghi = Trung (như game)
      if (i < 0) return 'khong_tick';
      if (i < BAC.length - 1) nv.phamChat = { ...nv.phamChat, [cg]: BAC[i + 1] };
      h.setData({ ...d, [cg]: true });
      return 'khong_tick';
    });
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
    tt.on('breakthrough', (e) => {
      try { if (e?.success) tt.game.modAction('van_hoa', 'nang_pham', {}); } catch (err) { mod.log('nâng phẩm chất lỗi', err); }
    });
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
      const moi2 = document.createElement('span');
      moi2.setAttribute('data-van-hoa-dp', '2');
      moi2.append('Phẩm chất đột phá ', Object.assign(document.createElement('b'), { textContent: '+1 bậc' }), ' (tối đa Hoàn Mỹ).');
      if ((el.textContent ?? '').trim().length < 120 && el.parentElement) {
        // mỗi dòng là một phần tử riêng: thêm một dòng ngay sau dòng "Chiêu trúng"
        const dong = el.cloneNode(false);
        dong.append(moi);
        const dong2 = el.cloneNode(false);
        dong2.append(moi2);
        el.after(dong, dong2);
      } else {
        el.append(document.createElement('br'), moi, document.createElement('br'), moi2); // cả khối là một phần tử: thêm xuống dòng rồi dòng mới
      }
    };
    // Màn Đột phá ghi "Phẩm chất nếu thành: Hạ – Thượng" theo luật gốc; với thể chất này thực tế sẽ cao hơn một bậc nên đổi chữ cho khớp.
    const BAC_TEN = { 'Hạ': 'Trung', 'Trung': 'Thượng', 'Thượng': 'Hoàn Mỹ', 'Hoàn Mỹ': 'Hoàn Mỹ' };
    const dichBac = (t) => t.replace(/Hoàn Mỹ|Thượng|Trung|Hạ/g, (m) => BAC_TEN[m]).replace(/Hoàn Mỹ\s*[–-]\s*Hoàn Mỹ/g, 'Hoàn Mỹ');
    const coTheChat = () => { try { return String(tt.state().run?.nhanVat?.theChat ?? '').endsWith(THE_CHAT); } catch { return false; } };
    const daVa = new WeakMap(); // nút chữ → chữ đã ghi (tránh vá lại chính kết quả của mình)
    function vaPhamXungKich(root) {
      if (!root || root.nodeType !== 1 || !(root.textContent ?? '').includes('Phẩm chất nếu thành') || !coTheChat()) return;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let thay = false, n;
      while ((n = w.nextNode())) {
        const v = n.nodeValue ?? '';
        if (!thay) {
          const i = v.indexOf('Phẩm chất nếu thành');
          if (i < 0) continue;
          const j = v.indexOf(':', i);
          const duoi = j >= 0 ? v.slice(j + 1) : '';
          if (/Hoàn Mỹ|Thượng|Trung|Hạ/.test(duoi)) {
            if (daVa.get(n) !== v) { const moi = v.slice(0, j + 1) + dichBac(duoi); n.nodeValue = moi; daVa.set(n, moi); }
            return;
          }
          thay = true; // chữ phẩm chất nằm ở nút kế tiếp
        } else if (/Hoàn Mỹ|Thượng|Trung|Hạ/.test(v)) {
          if (daVa.get(n) !== v) { const moi = dichBac(v); n.nodeValue = moi; daVa.set(n, moi); }
          return;
        }
      }
    }
    let raf = 0;
    const cho = new Set();
    new MutationObserver((ds) => {
      for (const d of ds) {
        for (const n of d.addedNodes) if (n.nodeType === 1) cho.add(n);
        if (d.type === 'characterData' && d.target.parentElement) cho.add(d.target.parentElement.closest('div') ?? d.target.parentElement);
      }
      if (raf || !cho.size) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const ds2 = [...cho]; cho.clear();
        for (const n of ds2) { try { xuLy(n); vaPhamXungKich(n.isConnected ? n : null); } catch (e) { mod.log('chèn dòng đột phá lỗi', e); } }
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  },
});
