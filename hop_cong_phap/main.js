// Hợp Nhất Công Pháp: gộp công pháp vào Vô Danh Quyết, tăng phẩm, tự chia điểm chỉ số.
import {
  LINEAGE_ID, STATS, MAX_GRADE, diemCua, lanCan, chiPhi, tinhTran, diemToiDa, dungBiDong,
  xetGop, moTaYeuCau, NAM_NGHICH_THIEN, kiemTraChia, gopDiem, giaBan, dungPatch, getStat,
} from './src/logic.js';

const MOD_ID = 'hop_cong_phap';
const fmt = (n) => Number(n).toLocaleString('vi-VN');

(window.tuTienMods ??= []).push({
  id: MOD_ID,
  ready(tt, mod) {
    const tui = () => tt.core['character/tui_do'];
    const itemBase = (id) => (typeof tt.itemBase === 'function' ? tt.itemBase(id) : String(id).split('~')[0]);
    const maxPham = () => Math.min(MAX_GRADE, Math.max(2, Math.floor(Number(mod.options.pham_toi_da ?? 8))));
    const heSoTien = () => Math.max(0, Number(mod.options.he_so_linh_thach ?? 1));
    const phamTen = (g) => {
      let ten = '';
      try { ten = tt.core['character/pham'].PHAM?.[g - 1]?.ten ?? ''; } catch { /* không có thì chỉ hiện số */ }
      return ten ? `phẩm ${g} (${ten})` : `phẩm ${g}`;
    };

    // ---- Dữ liệu công pháp gốc của game (để tính trần chỉ số và giá), không tính công pháp của mod này ----
    let baseCache = null;
    function baseItems() {
      if (baseCache) return baseCache;
      baseCache = [...tt.content.items.values()]
        .filter((d) => d.loai === 'cong_phap' && !String(d.id).includes('~') && !String(d.id).startsWith('item.hop_cong_phap_'))
        .map((d) => ({ pham: Number(d.pham_cap) || 1, biDong: d.bi_dong, gia: Number(d.gia) || 0 }));
      return baseCache;
    }
    const capAt = (pham) => tinhTran(baseItems(), pham);
    const defOf = (id) => tt.content.items.get(id);
    const phamOf = (id) => Number(defOf(id)?.pham_cap) || 1;

    // ---- Đọc trạng thái (chỉ đọc) ----
    const runNow = () => tt.state().run;
    const dataNow = () => runNow()?.modData?.[MOD_ID] ?? {};
    const bagOf = () => runNow()?.nhanVat?.tuiDo ?? {};
    // Công pháp đã khóa (nút Khóa của game) thì không dùng để hợp; đang đeo trên kinh mạch thì không nằm trong túi nên cũng không hiện
    const biKhoa = (id) => { try { return !!tt.core['character/item_lock']?.isItemLocked(runNow()?.nhanVat, id); } catch { return false; } };
    // Đang đặt trên lưới kinh mạch (kể cả khi game vẫn còn đếm trong túi) thì cũng ẩn
    const dangDeo = (id, nv = runNow()?.nhanVat) => !!nv?.kinhMach?.manh?.some((m) => m?.item === id);
    const lineageIds = () => Object.keys(bagOf()).filter((id) => bagOf()[id] > 0 && itemBase(id) === LINEAGE_ID && !biKhoa(id) && !dangDeo(id));
    const recOf = (id) => {
      const r = dataNow().v?.[id];
      if (r) return r;
      return { pham: phamOf(id), lan: 0, tong: 0, pts: {}, du: 0, ten: defOf(id)?.ten ?? 'Vô Danh Quyết' };
    };

    // ---- Hành động của mod: mọi lỗi người chơi ném LoiNguoiChoi để game hoàn tác và hiện popup ----
    function sai(msg) { throw new tt.core['kernel/context'].LoiNguoiChoi(msg); }

    mod.addAction('nhan', (ctx, _args, h) => {
      const nv = ctx.run.nhanVat;
      const co = Object.keys(nv.tuiDo ?? {}).some((id) => (nv.tuiDo[id] ?? 0) > 0 && itemBase(id) === LINEAGE_ID);
      if (co) sai('Bạn đang có Vô Danh Quyết trong túi rồi.');
      tui().nhanVaoTui(ctx, LINEAGE_ID, 1, 'mod');
      h.setData({ ...(h.data() ?? {}), claimed: true });
      return 'khong_tick';
    });

    mod.addAction('gop', (ctx, args, h) => {
      const { id, mats = [], alloc = {}, ten = '' } = args ?? {};
      const nv = ctx.run.nhanVat;
      const T = tui();
      if (itemBase(id) !== LINEAGE_ID) sai('Chỉ gộp vào Vô Danh Quyết (hoặc công pháp đã hợp nhất từ nó).');
      if (tt.core['character/item_lock']?.isItemLocked(nv, id)) sai('Công pháp gốc đang bị khóa, hãy mở khóa trước.');
      if (dangDeo(id, nv)) sai('Công pháp gốc đang đặt trên kinh mạch, hãy tháo xuống trước.');
      if (T.soTrongTui(nv, id) < 1) sai('Công pháp gốc không nằm trong túi (nếu đang đặt trên kinh mạch thì tháo xuống trước).');

      // Nguyên liệu và điểm
      let diem = 0;
      const dung = [];
      for (const [mid, nRaw] of mats) {
        const n = Math.floor(Number(nRaw));
        if (!(n > 0)) continue;
        const d = defOf(mid);
        if (!d || d.loai !== 'cong_phap') sai('Chỉ gộp được công pháp.');
        if (tt.core['character/item_lock']?.isItemLocked(nv, mid)) sai(`${d.ten} đang bị khóa, hãy mở khóa trước.`);
        if (dangDeo(mid, nv)) sai(`${d.ten} đang đặt trên kinh mạch, hãy tháo xuống trước.`);
        const can = n + (mid === id ? 1 : 0);
        if (T.soTrongTui(nv, mid) < can) sai(`Không đủ ${d.ten} trong túi.`);
        diem += n * diemCua(Number(d.pham_cap) || 1);
        dung.push([mid, n]);
      }
      if (!dung.length) sai('Chọn ít nhất một công pháp để gộp vào.');

      const data = h.data() ?? {};
      const cu = data.v?.[id] ?? { pham: phamOf(id), lan: 0, tong: 0, pts: {}, du: 0, ten: defOf(id)?.ten ?? 'Vô Danh Quyết' };
      const xet = xetGop({ pham: cu.pham, lan: cu.lan, phamToiDa: maxPham(), mats: dung.map(([mid, n]) => ({ pham: phamOf(mid), n })) });
      if (xet.loi) sai(xet.loi);
      const moi = { pham: xet.pham, lan: xet.lan };
      if (xet.nam > 0) {
        let con = Infinity;
        try { con = tt.core['character/natal'].lifespanLeft(nv); } catch { /* không đọc được thì bỏ qua kiểm tra */ }
        if (!(con > xet.nam)) sai(`Thọ nguyên không đủ để lĩnh ngộ ${xet.nam} năm (còn ${Math.floor(con)} năm).`);
      }
      const cap = capAt(moi.pham);
      const khaDung = (cu.du ?? 0) + diem;
      const loi = kiemTraChia(alloc, cu.pts ?? {}, cap, khaDung);
      if (loi) sai(loi);
      const them = Object.values(alloc).reduce((a, b) => a + b, 0);
      const tien = chiPhi(cu.pham, heSoTien());
      if ((nv.linhThach ?? 0) < tien) sai(`Thiếu linh thạch: cần ${fmt(tien)}, đang có ${fmt(nv.linhThach ?? 0)}.`);

      // Trừ nguyên liệu, công pháp gốc và linh thạch
      for (const [mid, n] of dung) T.layKhoiTui(ctx, mid, n);
      T.layKhoiTui(ctx, id, 1);
      if (tien > 0) tt.core['kernel/effects'].addStones(ctx, -tien);

      // Tạo công pháp mới
      const pts = gopDiem(cu.pts ?? {}, alloc);
      const tong = (cu.tong ?? 0) + 1;
      const tenMoi = String(ten).trim().slice(0, 30) || cu.ten || 'Vô Danh Quyết';
      const patch = dungPatch({ ten: tenMoi, pham: moi.pham, lan: moi.lan, tongLan: tong, gia: giaBan(baseItems(), moi.pham), pts, cap });
      let newId;
      try { newId = h.addItemVariant(LINEAGE_ID, patch); } catch (e1) {
        try { newId = h.addItemVariant(LINEAGE_ID, { ...patch, canh_gioi: Math.max(0, Math.min(5, moi.pham - 2)) }); } catch (e2) {
          mod.log('addItemVariant lỗi', e1, e2);
          sai(`Game từ chối công pháp mới: ${e2?.message ?? e2}`);
        }
      }
      T.nhanVaoTui(ctx, newId, 1, 'mod');
      if (xet.nam > 0) tt.core['kernel/time'].passTime(ctx, xet.nam); // lĩnh ngộ: thời gian trôi
      if (id !== LINEAGE_ID) { try { h.removeItemVariant(id); } catch { /* còn chỗ khác giữ thì để lại */ } }

      const v = { ...(data.v ?? {}) };
      delete v[id];
      v[newId] = { pham: moi.pham, lan: moi.lan, tong, pts, du: khaDung - them, ten: tenMoi };
      h.setData({ ...data, v, last: { id: newId, pham: moi.pham, tong, len: moi.pham > cu.pham, nam: xet.nam } });
      return 'khong_tick';
    });

    function act(name, args) {
      if (!runNow()) { tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)'); return false; }
      try { tt.game.modAction(MOD_ID, name, args); return true; } catch (e) {
        console.error('[hop_cong_phap]', e);
        tt.ui.toast(e?.message ?? String(e));
        return false;
      }
    }

    // ---- Giao diện ----
    const shared = { intent: null, onIntent: null, lastTip: null }; // nút trong bảng thông tin công pháp nhờ bảng gộp chọn sẵn món
    function mount(el) {
      const kit = tt.ui.kit;
      const box = (tag, css) => { const n = document.createElement(tag); if (css) n.style.cssText = css; return n; };
      const sel = { id: null, mats: new Map(), alloc: new Map(), ten: '' };
      let lastSig = '';

      const root = box('div', 'display:flex;flex-direction:column;gap:8px');
      el.append(root);

      function sig() {
        const d = dataNow();
        return JSON.stringify([bagOf(), d.v, d.claimed, runNow()?.nhanVat?.linhThach]);
      }

      const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
      function totalAlloc() { let t = 0; for (const v of sel.alloc.values()) t += v; return t; }

      function applyIntent() {
        const it = shared.intent;
        shared.intent = null;
        if (!it) return;
        const ids = lineageIds();
        if (!ids.length) return;
        if (it.base && ids.includes(it.base)) { sel.id = it.base; sel.mats.clear(); sel.alloc.clear(); }
        if (!sel.id || !ids.includes(sel.id)) { sel.id = ids[0]; sel.mats.clear(); sel.alloc.clear(); }
        if (it.mat && it.mat !== sel.id) {
          const max = (bagOf()[it.mat] ?? 0) - (it.mat === sel.id ? 1 : 0);
          if (max > 0) sel.mats.set(it.mat, Math.min(max, (sel.mats.get(it.mat) ?? 0) + 1));
        }
      }

      function render() {
        root.replaceChildren();
        const run = runNow();
        if (!run) { root.append(Object.assign(box('div'), { textContent: 'Chưa vào game (chưa có kiếp đang chơi).' })); return; }
        const nv = run.nhanVat;

        // Nhận công pháp gốc
        const ids = lineageIds();
        if (!ids.length) {
          const note = box('div', 'opacity:.85');
          note.textContent = 'Bạn chưa có Vô Danh Quyết trong túi.';
          root.append(note, kit.button({ text: 'Nhận Vô Danh Quyết (miễn phí)', kind: 'primary', block: true, onClick: () => act('nhan') }));
          sel.id = null;
          return;
        }
        if (!sel.id || !ids.includes(sel.id)) { sel.id = ids[0]; sel.mats.clear(); sel.alloc.clear(); }

        // Chọn công pháp gốc
        if (ids.length > 1) {
          const s = box('select', 'width:100%;padding:4px');
          for (const id of ids) {
            const r = recOf(id);
            s.append(new Option(`${r.ten} · ${phamTen(r.pham)} · ${bagOf()[id]} cái`, id));
          }
          s.value = sel.id;
          s.onchange = () => { sel.id = s.value; sel.mats.clear(); sel.alloc.clear(); render(); };
          root.append(s);
        }
        const rec = recOf(sel.id);

        const head = box('div', 'padding:6px 8px;border:1px solid #8884;border-radius:6px');
        const t1 = box('div', 'font-weight:600');
        t1.textContent = `${rec.ten} · ${phamTen(rec.pham)}`;
        const t2 = box('div', 'font-size:12px;opacity:.8');
        t2.textContent = `Đã gộp ${rec.tong} lần${lanCan(rec.pham) && rec.pham < maxPham() ? ` · tiến độ ${Math.min(rec.lan, lanCan(rec.pham))}/${lanCan(rec.pham)} lần` : ''}`;
        const t4 = box('div', 'font-size:12px;margin-top:2px');
        t4.textContent = moTaYeuCau(rec.pham, rec.lan, maxPham());
        const bd = defOf(sel.id)?.bi_dong;
        const t3 = box('div', 'font-size:12px;opacity:.8;margin-top:2px');
        const parts = STATS.map((s) => [s, getStat(bd, s.key)]).filter(([, v]) => v > 0).map(([s, v]) => `${s.label} ${v}`);
        t3.textContent = parts.length ? parts.join(' · ') : 'Chưa có chỉ số';
        head.append(t1, t2, t4, t3);
        root.append(head);

        // Nguyên liệu: chỉ công pháp từ phẩm hiện tại trở lên
        root.append(kit.section({ title: `Công pháp đem gộp (từ phẩm ${rec.pham} trở lên)` }));
        const matList = box('div', 'display:flex;flex-direction:column;gap:4px;max-height:30vh;overflow:auto');
        const all = Object.entries(bagOf())
          .filter(([id, n]) => n > 0 && defOf(id)?.loai === 'cong_phap' && !biKhoa(id) && !dangDeo(id))
          .map(([id, n]) => ({ id, max: n - (id === sel.id ? 1 : 0) }))
          .filter((c) => c.max > 0);
        const candidates = all.filter((c) => phamOf(c.id) >= rec.pham).sort((a, b) => phamOf(b.id) - phamOf(a.id));
        const biLoai = all.length - candidates.length;
        for (const [id] of [...sel.mats]) if (!candidates.some((c) => c.id === id)) sel.mats.delete(id);
        if (!candidates.length) {
          const e = box('div', 'opacity:.7;font-size:12px');
          e.textContent = 'Túi không có công pháp nào đủ phẩm để gộp.';
          matList.append(e);
        }
        for (const c of candidates) {
          const d = defOf(c.id);
          const row = box('div', 'display:flex;align-items:center;gap:6px');
          const name = box('div', 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap');
          name.textContent = `${d.ten}`;
          name.classList.add(`pham-${phamOf(c.id)}`);
          name.title = `${phamTen(phamOf(c.id))} · +${diemCua(phamOf(c.id))} điểm mỗi cái`;
          const pt = box('span', 'font-size:12px;opacity:.7;white-space:nowrap');
          pt.textContent = `P${phamOf(c.id)} +${diemCua(phamOf(c.id))}đ (có ${c.max})`;
          const inp = box('input', 'width:56px;padding:4px;text-align:center');
          inp.type = 'number'; inp.min = '0'; inp.max = String(c.max); inp.step = '1';
          inp.value = String(sel.mats.get(c.id) ?? 0);
          inp.onfocus = () => inp.select();
          inp.oninput = () => {
            const n = Math.min(c.max, num(inp.value));
            if (n > 0) sel.mats.set(c.id, n); else sel.mats.delete(c.id);
            refresh();
          };
          row.append(name, pt, inp);
          matList.append(row);
        }
        root.append(matList);
        if (biLoai > 0) {
          const e = box('div', 'font-size:12px;opacity:.7');
          e.textContent = `${biLoai} công pháp trong túi thấp hơn phẩm ${rec.pham} nên không gộp được.`;
          root.append(e);
        }

        // Chia điểm
        root.append(kit.section({ title: 'Chia điểm vào chỉ số' }));
        const pool = box('div', 'font-weight:600');
        root.append(pool);
        const allocBox = box('div', 'display:flex;flex-direction:column;gap:4px');
        const rows = [];
        for (const s of STATS) {
          const row = box('div', 'display:flex;align-items:center;gap:6px');
          const lab = box('div', 'flex:1;min-width:0');
          const cur = getStat(bd, s.key);
          lab.textContent = `${s.label}${cur > 0 ? ` (${cur})` : ''}`;
          const lim = box('span', 'font-size:12px;opacity:.7;white-space:nowrap');
          const inp = box('input', 'width:56px;padding:4px;text-align:center');
          inp.type = 'number'; inp.min = '0'; inp.step = '1';
          inp.value = String(sel.alloc.get(s.key) ?? 0);
          inp.onfocus = () => inp.select();
          const r = { s, lim, inp, conNhan: 0 };
          inp.oninput = () => {
            const n = Math.min(r.conNhan, num(inp.value));
            if (n > 0) sel.alloc.set(s.key, n); else sel.alloc.delete(s.key);
            refresh();
          };
          row.append(lab, lim, inp);
          allocBox.append(row);
          rows.push(r);
        }
        root.append(allocBox);
        const trenNote = box('div', 'font-size:12px;opacity:.7');
        trenNote.textContent = 'Trần chỉ số theo phẩm sau lần gộp này. Điểm chưa dùng được giữ lại cho lần sau.';
        root.append(trenNote);

        // Tên mới và nút gộp
        const nameIn = box('input', 'width:100%;box-sizing:border-box;padding:4px 8px');
        nameIn.type = 'text'; nameIn.maxLength = 30;
        nameIn.placeholder = `Đặt tên mới (để trống giữ "${rec.ten}")`;
        nameIn.value = sel.ten;
        nameIn.oninput = () => { sel.ten = nameIn.value; };
        root.append(nameIn);

        const sum = box('div', 'font-size:13px');
        const kqLine = box('div', 'font-size:13px;font-weight:600');
        root.append(kqLine, sum);
        const goBtn = kit.button({ text: 'Gộp công pháp', kind: 'primary', block: true, onClick: () => {
          const mats = [...sel.mats.entries()];
          const alloc = Object.fromEntries(sel.alloc.entries());
          if (act('gop', { id: sel.id, mats, alloc, ten: sel.ten })) {
            sel.mats.clear(); sel.alloc.clear();
            const last = dataNow().last;
            if (last) tt.ui.toast(last.len ? `Đã lên ${phamTen(last.pham)}!${last.nam ? ` (lĩnh ngộ ${last.nam} năm)` : ''}` : `Gộp thành công (tổng ${last.tong} lần)`);
          }
        } });
        root.append(goBtn);

        function refresh() {
          let diem = 0;
          const matInfo = [];
          for (const [id, n] of sel.mats) { diem += n * diemCua(phamOf(id)); matInfo.push({ pham: phamOf(id), n }); }
          const xet = xetGop({ pham: rec.pham, lan: rec.lan, phamToiDa: maxPham(), mats: matInfo });
          const phamMoi = xet.loi ? rec.pham : xet.pham;
          const cap = capAt(phamMoi);
          // cập nhật giới hạn từng chỉ số theo phẩm sau lần gộp; kẹp lại điểm đã nhập nếu trần thấp đi
          for (const r of rows) {
            const toiDa = diemToiDa(cap, r.s.key);
            r.conNhan = Math.max(0, toiDa - (rec.pts?.[r.s.key] ?? 0));
            r.lim.textContent = r.conNhan > 0 ? `≤ ${r.conNhan}` : 'đã trần';
            r.inp.max = String(r.conNhan);
            r.inp.disabled = r.conNhan <= 0;
            const have = sel.alloc.get(r.s.key) ?? 0;
            if (have > r.conNhan) { if (r.conNhan > 0) sel.alloc.set(r.s.key, r.conNhan); else sel.alloc.delete(r.s.key); r.inp.value = String(Math.min(have, r.conNhan)); }
          }
          const khaDung = (rec.du ?? 0) + diem;
          const dung = totalAlloc();
          pool.textContent = `Điểm: ${fmt(khaDung)} (giữ lại ${fmt(rec.du ?? 0)} + gộp ${fmt(diem)}) · đã chia ${fmt(dung)} · còn ${fmt(khaDung - dung)}`;
          pool.style.color = dung > khaDung ? '#c0392b' : '';
          const tien = chiPhi(rec.pham, heSoTien());
          const du = (nv.linhThach ?? 0) >= tien;
          if (xet.loi) kqLine.textContent = xet.loi;
          else if (xet.len) kqLine.textContent = `Lần gộp này sẽ lên ${phamTen(xet.pham)}${xet.nam ? `, lĩnh ngộ ${xet.nam} năm` : ''}.`;
          else kqLine.textContent = `Sau lần gộp này: ${phamTen(rec.pham)}${lanCan(rec.pham) && rec.pham < maxPham() ? `, tiến độ ${Math.min(xet.lan, lanCan(rec.pham))}/${lanCan(rec.pham)}` : ''}.`;
          kqLine.style.color = xet.loi ? '#c0392b' : '';
          sum.textContent = `Chi phí: ${fmt(tien)} linh thạch (đang có ${fmt(nv.linhThach ?? 0)})`;
          sum.style.color = du ? '' : '#c0392b';
          const sai2 = diem <= 0 || dung > khaDung || !du || !!xet.loi;
          goBtn.disabled = sai2;
          goBtn.style.opacity = sai2 ? '.5' : '';
        }
        refresh();
      }

      applyIntent();
      render();
      lastSig = sig();
      shared.onIntent = () => { applyIntent(); render(); lastSig = sig(); };
      const stop = tt.subscribe(() => { const s = sig(); if (s !== lastSig) { lastSig = s; render(); } });
      return () => { shared.onIntent = null; stop?.(); };
    }

    mod.ui.addPanel({ id: 'hop', title: 'Hợp Nhất Công Pháp', mount });

    // ---- Nút "Hợp" cạnh nút Khóa trên thẻ công pháp (game không có chỗ cắm cho mod ở hàng nút gốc nên chèn vào DOM) ----
    // Slot itemTooltip chỉ để biết thẻ đang mở là món nào (itemId); không hiện gì.
    mod.ui.addSlot('itemTooltip', {
      id: 'hop',
      mount(el, _tt, itemId) { shared.lastTip = itemId; el.style.display = 'none'; },
    });

    const norm = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
    // Giao diện mới: nút Khóa chỉ còn là biểu tượng, hàng nút là [biểu tượng khóa] [Tháo] [Dời] [×]. Neo vào chữ Tháo/Dời (và Khóa cho bản cũ).
    const isKhoa = (b) => ['khóa', 'khoá', 'mở khóa', 'mở khoá', 'tháo', 'dời'].includes(norm(b.textContent));
    // Mọi bản Vô Danh Quyết (trong túi hoặc đang đặt trên kinh mạch, chưa khóa) để nhận ra thẻ
    const lineageAll = () => {
      const nv = runNow()?.nhanVat; const set = new Set();
      for (const id of Object.keys(bagOf())) if (bagOf()[id] > 0) set.add(id);
      for (const m of nv?.kinhMach?.manh ?? []) if (m?.item) set.add(m.item);
      return [...set].filter((id) => itemBase(id) === LINEAGE_ID && !biKhoa(id));
    };
    // Đoán món của thẻ: ưu tiên món vừa mở (slot), không thì khớp theo tên trong túi (tên dài nhất thắng)
    function resolveCard(card) {
      const text = norm(card.textContent);
      const ids = lineageAll(); // chỉ Vô Danh Quyết và các bản đã hợp nhất mới có nút Hợp
      const hit = ids.filter((id) => text.includes(norm(defOf(id)?.ten)));
      if (!hit.length) return undefined;
      if (shared.lastTip && hit.includes(shared.lastTip)) return shared.lastTip;
      hit.sort((x, y) => norm(defOf(y).ten).length - norm(defOf(x).ten).length);
      return hit[0];
    }
    // Đóng hành trang: đóng bảng Nhân vật qua store của game, bấm nút × của thẻ, rồi gửi phím Esc cho chắc
    function closeBag(card) {
      try { tt.src?.store?.useUi?.getState?.().dongPanel?.('nhanVat'); } catch { /* thử cách khác */ }
      try {
        const close = [...(card?.querySelectorAll('button') ?? [])].find((b) => /^(×|✕|✖|x)$/i.test(b.textContent.trim()) || /đóng|close/i.test(`${b.getAttribute('aria-label') ?? ''} ${b.title ?? ''}`));
        close?.click();
      } catch { /* bỏ qua */ }
      try { for (const t of [document, window]) t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true })); } catch { /* bỏ qua */ }
    }
    function injectButtons() {
      if (!runNow()) return;
      const seen = new Set();
      for (const khoa0 of document.querySelectorAll('button')) {
        if (!isKhoa(khoa0) || !khoa0.parentElement) continue;
        const row = khoa0.parentElement;
        if (seen.has(row)) continue; seen.add(row);
        if (row.querySelector('[data-hcp]')) continue;
        const khoa = [...row.children].filter((b) => b.tagName === 'BUTTON' && isKhoa(b)).pop() ?? khoa0;
        // lên tới thẻ chứa tên món (tối đa 8 cấp)
        let card = row; let id;
        for (let i = 0; i < 8 && card && !id; i++) {
          card = card.parentElement;
          if (!card) break;
          // leo quá thẻ (chứa nhiều nút Khóa của thẻ khác) thì dừng, tránh nhận nhầm tên ở thẻ khác
          if (new Set([...card.querySelectorAll('button')].filter(isKhoa).map((b) => b.parentElement)).size > 1) break;
          id = resolveCard(card);
        }
        if (!id) continue;
        const btn = khoa.cloneNode(false);
        btn.removeAttribute('disabled');
        btn.removeAttribute('title');
        btn.setAttribute('data-hcp', '1');
        btn.textContent = 'Hợp';
        btn.title = 'Hợp nhất công pháp này';
        btn.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          if (dangDeo(id) || !(bagOf()[id] > 0) || !lineageIds().includes(id)) { tt.ui.toast('Hãy tháo công pháp khỏi kinh mạch (và mở khóa nếu đang khóa) rồi mới hợp.'); return; }
          shared.intent = { base: id };
          closeBag(card);
          // mở bảng gộp sau khi hành trang đã đóng (để lệnh đóng không đóng luôn bảng của mod)
          setTimeout(() => { if (shared.onIntent) shared.onIntent(); mod.ui.openPanel('hop'); }, 60);
        });
        khoa.after(btn);
      }
    }
    let raf = 0;
    const obs = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; try { injectButtons(); } catch (e) { mod.log('injectButtons lỗi', e); } }); });
    obs.observe(document.body, { childList: true, subtree: true });

    mod.log('Hợp Nhất Công Pháp sẵn sàng');
  },
});
