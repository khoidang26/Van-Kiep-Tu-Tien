// Mod "Nguyên Thần Thứ Hai" (id phan_than): công pháp item.phan_than_vo_sac_quyet (xem content/items/cong_phap.yaml).
// Khi công pháp nằm trên lưới kinh mạch, mỗi trận có thêm một phân thân (đồng minh AI) sao chép người chơi.
// Sức phân thân theo tiến độ luyện: từ SUC_DAU (mới đặt) tới 100% (Viên mãn = bằng bản gốc).
// Dùng mod.patch (code layer, không có cam kết giữa các bản game): nếu game đổi hàm, sửa lại ở đây.

const ITEM = 'item.phan_than_vo_sac_quyet';
const NAM_VIEN_MAN = { game: 500, trung_binh: 200, nhanh: 100, thu_nghiem: 10 }; // số năm trên lưới để Viên mãn
const SUC_DAU = 0.25; // sức phân thân (so với bản gốc) khi vừa đặt công pháp lên lưới
const DONG_MINH_TOI_DA = 11;
const TEN = 'Nguyên Thần';
const SO_TOI_DA = 3; // Nhất Khí Hóa Tam Thanh: tổng 3 nguyên thần
const laCP = (id) => typeof id === 'string' && (id === ITEM || id.startsWith(ITEM + '~'));
/** id công pháp hiện tại của nhân vật: bản Nghịch Thiên (biến thể) nếu có, không thì bản gốc */
const idCP = (nv) => {
  const km = nv?.kinhMach ?? {};
  for (const m of km.manh ?? []) if (laCP(m.item) && m.item !== ITEM) return m.item;
  for (const k of Object.keys(nv?.tuiDo ?? {})) if (laCP(k) && k !== ITEM) return k;
  for (const k of km.daLinhNgo ?? []) if (laCP(k) && k !== ITEM) return k;
  return ITEM;
};
const dataOf = (run) => run?.modData?.phan_than ?? {};
const tamThanhOf = (run) => !!dataOf(run).tam_thanh;
const soOf = (run) => (tamThanhOf(run) ? Math.min(SO_TOI_DA, Math.max(1, Math.floor(dataOf(run).so ?? SO_TOI_DA))) : 1); // dự phòng nếu không đọc được hằng số của game

(window.tuTienMods ??= []).push({
  id: 'phan_than', // phải trùng id trong mod.yaml
  boot(tt, mod) {
    const clone = (v) => (v === undefined ? undefined : structuredClone(v));
    const dangDat = (nv) => !!nv?.kinhMach?.manh?.some((m) => laCP(m.item));

    /** Tiến độ luyện: { co, thuanThuc, nam, namCan, p (0..1), vienMan, suc (0..1), bac (tên bậc) } */
    function tienDo(nv) {
      const K = tt.core['character/kinh_mach'];
      const namCan = NAM_VIEN_MAN[mod.options.vien_man_nam] ?? NAM_VIEN_MAN.nhanh;
      const thuanThuc = K.masteryOf(nv, idCP(nv)); // 0.5 (mới đặt) → 1 (Đại thành)
      const nam = nv.kinhMach?.wornYears?.[idCP(nv)] ?? 0; // năm cộng dồn nằm trên lưới
      const a = Math.min(1, Math.max(0, (thuanThuc - 0.5) / 0.5)); // nửa đầu: thuần thục
      const b = Math.min(1, nam / namCan); // nửa sau: số năm trên lưới
      const vienMan = thuanThuc >= 1 && nam >= namCan;
      const p = vienMan ? 1 : Math.min(0.999, 0.5 * a + 0.5 * b);
      return {
        co: dangDat(nv),
        thuanThuc,
        nam,
        namCan,
        p,
        vienMan,
        suc: SUC_DAU + (1 - SUC_DAU) * p,
        bac: vienMan ? 'Viên mãn' : K.masteryTier(thuanThuc),
      };
    }

    // Công pháp rơi dễ hơn từ Vô Sắc Linh Ảnh (mặc định của "rơi hiếm" khá thấp)
    mod.modify('dropChance', ({ item, value }) => {
      const id = typeof item === 'string' ? item : item?.id;
      return laCP(id) ? Math.max(value, 0.35) : value;
    });

    // Phẩm hiển thị: Địa phẩm; lĩnh ngộ Nhất Khí Hóa Tam Thanh thì lên thẳng Nghịch Thiên phẩm (không còn lên Thiên / Tiên / Thần theo tiến độ).
    // Phẩm gốc trong dữ liệu giữ Địa nên yêu cầu cảnh giới (Trúc Cơ) không đổi.
    // Màu lấy thẳng từ biến CSS của game (--pham-N) để luôn đúng màu phẩm; chỉ dùng màu dự phòng khi không đọc được
    const MAU_DU = { 4: '#9b59d0', 5: '#5fb0ff', 6: '#f06ab4', 7: '#e04a3f', 8: '#ffb02e' };
    const mauGame = (n) => {
      try { return getComputedStyle(document.documentElement).getPropertyValue(`--pham-${n}`).trim() || MAU_DU[n]; } catch { return MAU_DU[n]; }
    };
    const TEN_PHAM = { 4: 'Địa phẩm', 5: 'Thiên phẩm', 6: 'Tiên phẩm', 7: 'Thần phẩm', 8: 'Nghịch Thiên phẩm' };
    const PHAM = [4, 8].map((n) => ({ pham: n, ten: TEN_PHAM[n], get mau() { return mauGame(n); } }));
    const phamHienTai = () => (tamThanhOf(tt.state().run) ? PHAM[1] : PHAM[0]);
    const idOf = (item) => (typeof item === 'string' ? item : item?.id);

    // Hai hook hiển thị phẩm dưới đây là thử nghiệm: nếu game không có hook này thì bỏ qua, không làm hỏng mod.
    try {
      mod.modify('itemTile', ({ item, value }) => {
        if (!laCP(idOf(item))) return value;
        try { const p = phamHienTai(); return { ...value, pham: p.pham, color: p.mau }; } catch { return value; }
      });
    } catch (e) { mod.log('bỏ qua hook itemTile:', e); }
    try {
      mod.modify('itemCard', ({ item, value }) => {
        if (!laCP(idOf(item))) return value;
        try { const p = phamHienTai(); return { ...value, pham: { label: p.ten, color: p.mau } }; } catch { return value; }
      });
    } catch (e) { mod.log('bỏ qua hook itemCard:', e); }

    // Dòng mô tả thêm trên thẻ công pháp
    mod.modify('itemTooltip', ({ item, value }) => {
      if (!laCP(idOf(item))) return value;
      let ten = PHAM[0].ten;
      try { ten = phamHienTai().ten; } catch { /* giữ mặc định */ }
      return [
        ...(Array.isArray(value) ? value : []),
        `Phẩm hiện tại: ${ten}. Lĩnh ngộ Nhất Khí Hóa Tam Thanh thì từ Địa phẩm lên thẳng Nghịch Thiên phẩm.`,
        `Vào trận: sinh một nguyên thần thứ hai của ngươi, sức ${Math.round(SUC_DAU * 100)}% khi mới đặt, tăng theo độ thuần thục và số năm nằm trên lưới.`,
        'Viên mãn: nguyên thần có khí huyết, pháp lực, chiêu thức bằng bản gốc.',
        'Sau Viên mãn có thể lĩnh ngộ Nhất Khí Hóa Tam Thanh (Nghịch Thiên phẩm): triệu hồi thêm 2 nguyên thần, tổng cộng 3.',
      ];
    });

    // Hành động của nút "Nhận công pháp": cho vật vào túi
    mod.addAction('nhan_cong_phap', (ctx) => {
      tt.core['kernel/effects'].applyEffects([{ add_item: idCP(ctx.run.nhanVat) }], ctx);
      return 'khong_tick';
    });

    // Hành động của nút "Tăng tiến độ": lên một bậc thuần thục; hết bậc thì cộng đủ số năm để Viên mãn
    mod.addAction('tang_tien_do', (ctx) => {
      const km = ctx.run.nhanVat.kinhMach;
      const loi = (t) => new (tt.core['kernel/context'].LoiNguoiChoi)(t);
      if (!km.daLinhNgo?.some(laCP)) throw loi('Cần có công pháp và đặt lên lưới kinh mạch ít nhất một lần trước.');
      const m = tt.core['character/kinh_mach'].masteryOf(ctx.run.nhanVat, idCP(ctx.run.nhanVat));
      if (m < 0.999) {
        const moc = [0.5 + 0.5 / 3, 0.5 + 1 / 3, 1]; // Nhập môn, Tiểu thành, Đại thành (Sơ khuy là 0.5)
        km.mastery = { ...(km.mastery ?? {}), [idCP(ctx.run.nhanVat)]: moc.find((x) => x > m + 1e-6) };
      } else {
        const can = NAM_VIEN_MAN[mod.options.vien_man_nam] ?? NAM_VIEN_MAN.nhanh;
        if ((km.wornYears?.[idCP(ctx.run.nhanVat)] ?? 0) >= can) throw loi('Công pháp đã Viên mãn.');
        km.wornYears = { ...(km.wornYears ?? {}), [idCP(ctx.run.nhanVat)]: can };
      }
      return 'khong_tick';
    });

    // Đổi công pháp sang vật phẩm Nghịch Thiên thật (biến thể) để túi đồ xếp vào nhóm Nghịch Thiên.
    // Thử lần lượt vài bộ chỉ số vì không chắc bộ nào qua kiểm tra của game; lỗi thì bỏ qua, mod vẫn chạy (chỉ còn đổi chữ hiển thị).
    function doiNghichThien(ctx, h) {
      const nv = ctx.run.nhanVat;
      if (idCP(nv) !== ITEM) return true; // đã đổi rồi
      const bi = { toc_do: 0.45, dot_pha: 0.08, khang_tam_ma: 0.06 };
      const thu = [
        { pham_cap: 8, canh_gioi: 1, gia: 10000, linh_luc: 5.5, tag: ['phan_than', 'di_bao'], bi_dong: bi },
        { pham_cap: 8, canh_gioi: 2, gia: 10000, linh_luc: 5.5, tag: ['phan_than', 'di_bao'], bi_dong: bi },
        { pham_cap: 8, canh_gioi: 2, gia: 10000, linh_luc: 5.5, tag: ['phan_than', 'di_bao'] },
        { pham_cap: 8 },
      ];
      let moi = null; let loiCuoi = null;
      for (const p of thu) { try { moi = h.addItemVariant(ITEM, p); break; } catch (e) { loiCuoi = e; } }
      if (!moi) { mod.log('không tạo được bản Nghịch Thiên:', loiCuoi); const d = h.data() ?? {}; h.setData({ ...d, loi_bien_the: String(loiCuoi?.message ?? loiCuoi) }); return false; }
      const km = nv.kinhMach ?? (nv.kinhMach = {});
      for (const m of km.manh ?? []) if (m.item === ITEM) m.item = moi;
      if (nv.tuiDo && nv.tuiDo[ITEM] !== undefined) { nv.tuiDo[moi] = (nv.tuiDo[moi] ?? 0) + nv.tuiDo[ITEM]; delete nv.tuiDo[ITEM]; }
      if (km.mastery && ITEM in km.mastery) { km.mastery[moi] = km.mastery[ITEM]; delete km.mastery[ITEM]; }
      if (km.wornYears && ITEM in km.wornYears) { km.wornYears[moi] = km.wornYears[ITEM]; delete km.wornYears[ITEM]; }
      if (Array.isArray(km.daLinhNgo)) km.daLinhNgo = km.daLinhNgo.map((x) => (x === ITEM ? moi : x));
      const d = h.data() ?? {}; h.setData({ ...d, bien_the: moi, loi_bien_the: undefined });
      return true;
    }
    // Cho bản lưu đã lĩnh ngộ từ trước: đổi sang vật phẩm Nghịch Thiên khi bấm (nút tự gọi ở ready)
    mod.addAction('doi_pham', (ctx, args, h) => {
      if (tamThanhOf(ctx.run) && !ctx.run.tran) doiNghichThien(ctx, h);
      return 'khong_tick';
    });

    // Viên mãn rồi thì lĩnh ngộ Nhất Khí Hóa Tam Thanh; sau đó mỗi lần bấm là đổi số nguyên thần vào trận (1 → 2 → 3 → 1)
    mod.addAction('tam_thanh', (ctx, args, h) => {
      const loi = (t) => new (tt.core['kernel/context'].LoiNguoiChoi)(t);
      const nv = ctx.run.nhanVat;
      const d = h.data() ?? {};
      if (args?.chiLinhNgo && d.tam_thanh) throw loi('Đã lĩnh ngộ Nhất Khí Hóa Tam Thanh rồi.');
      if (!d.tam_thanh) {
        if (!nv.kinhMach?.daLinhNgo?.some(laCP)) throw loi('Cần lĩnh ngộ công pháp trước.');
        if (!tienDo(nv).vienMan) throw loi('Cần tu luyện công pháp đến Viên mãn mới lĩnh ngộ được Nhất Khí Hóa Tam Thanh.');
        h.setData({ ...d, tam_thanh: true, so: SO_TOI_DA });
        try { doiNghichThien(ctx, h); } catch (e) { mod.log('doiNghichThien lỗi:', e); }
      } else {
        const so = Math.min(SO_TOI_DA, Math.max(1, Math.floor(d.so ?? SO_TOI_DA)));
        h.setData({ ...d, so: so >= SO_TOI_DA ? 1 : so + 1 });
      }
      return 'khong_tick';
    });

    // Thêm nguyên thần (1 hoặc 3 tùy Nhất Khí Hóa Tam Thanh) vào danh sách đồng minh `dm`, chép từ bên ta `ta`.
    function themNguyenThan(ctx, ta, dm) {
      try {
        const nv = ctx.run?.nhanVat;
        if (!nv || !dangDat(nv) || !ta || !Array.isArray(dm)) return;
        if (dm.some((u) => u?.nguyenThanPhanThan)) return; // đã thêm rồi (tránh thêm hai lần khi hai chỗ vá cùng chạy)
        let toiDa = DONG_MINH_TOI_DA;
        try { toiDa = tt.core['balance/combat'].DONG_MINH_TOI_DA ?? toiDa; } catch { /* giữ dự phòng */ }

        const td = tienDo(nv);
                const S = tt.core['combat/setup'];
        const so = soOf(ctx.run);
        const sucThem = Math.min(100, Math.max(10, Number(mod.options.suc_them ?? 100))) / 100;

        for (let i = 0; i < so; i++) {
          if (dm.length >= toiDa) break;
          const k = i === 0 ? td.suc : td.suc * sucThem; // nguyên thần thêm có thể yếu hơn theo tùy chọn
          const ten = i === 0 ? `${ta.ten} (${TEN})` : `${ta.ten} (${TEN} ${i + 1})`;

          // Dựng sẵn một đồng minh hợp lệ cùng cảnh giới (đúng đường game dựng đồng hành), rồi chép người chơi lên.
          const u = S.taoDongMinh(
            { ten, canhGioi: nv.canhGioi, tieuCanhGioi: nv.tieuCanhGioi, he: ta.he?.[0] ?? 'kim', power: 1 },
            ctx.content,
          );
          u.ten = ten;
          u.he = [...ta.he];
          u.toc = ta.toc;
          u.bac = ta.bac;
          u.hoThe = ta.hoThe;
          u.khiHuyetToiDa = Math.max(1, Math.round(ta.khiHuyetToiDa * k));
          u.khiHuyet = u.khiHuyetToiDa;
          if (typeof ta.spellPower === 'number') u.spellPower = ta.spellPower * k;
          if (typeof ta.bodyPower === 'number') u.bodyPower = ta.bodyPower * k;
          if (ta.effectResist !== undefined) u.effectResist = ta.effectResist;
          if (ta.kindResist) u.kindResist = clone(ta.kindResist);
          if (ta.perks) u.perks = clone(ta.perks);

          // Chiêu: chép chiêu của người chơi, bỏ chiêu bản mệnh / tế huyết / bắt thú / lệnh ngự linh (chỉ có nghĩa với bản thể)
          const chieu = (ta.chieu ?? [])
            .filter((c) => !c.natal && !c.breakNatal && !c.bloodYears && !c.bat && !c.lenh)
            .map((c) => clone(c));
          if (chieu.length) {
            u.chieu = chieu;
            u.hoi = {};
            const dau = chieu[0].id ?? 'quyen';
            u.yDinh = dau;
            u.keHoach = [dau, 'quyen'];
          }
          if (typeof ta.linhLucToiDa === 'number') {
            u.linhLucToiDa = ta.linhLucToiDa;
            u.linhLuc = ta.linhLuc;
            u.linhLucMoiLuot = ta.linhLucMoiLuot;
          }
          u.doDung = [];

          u.nguyenThanPhanThan = true;
          dm.push(u);
          mod.log(`${ten} vào trận: sức ${Math.round(k * 100)}% (${td.bac})`);
        }
      } catch (e) {
        mod.log('không dựng được nguyên thần, bỏ qua:', e);
      }
    }

    // Trận thường / bí cảnh / tỉ thí...: thêm vào lúc dựng các bên của trận
    mod.patch('core/combat/setup', 'dungCacBen', (goc) => (ctx, req) => {
      const out = goc(ctx, req);
      themNguyenThan(ctx, out?.ta, out?.dm);
      return out;
    });

    // Vô Nhai Uyên: game dựng trận tầng với "không đồng minh" (startTowerFight) nên phải vá thêm hai chỗ:
    //  - startTowerFight / towerFightPreview chỉ để nhớ ctx đang dựng trận tầng
    //  - taoTran (dựng TranState) nhận danh sách đồng minh: nếu đang dựng trận tầng mà chưa có nguyên thần thì thêm vào
    let towerCtx = null;
    const boc = (goc) => (ctx, ...r) => { const cu = towerCtx; towerCtx = ctx; try { return goc(ctx, ...r); } finally { towerCtx = cu; } };
    try {
      mod.patch('core/tower/climb', 'startTowerFight', (goc) => (ctx, ...r) => {
        const kq = boc(goc)(ctx, ...r);
        try {
          const nv = ctx.run?.nhanVat;
          if (nv && dangDat(nv) && ctx.run?.tran && !(ctx.run.tran.dongMinh ?? []).some((u) => u?.nguyenThanPhanThan)) {
            mod.log('Vô Nhai Uyên: chưa thêm được nguyên thần vào trận (game dựng trận tầng theo đường khác)');
          }
        } catch { /* bỏ qua */ }
        return kq;
      });
    } catch (e) { mod.log('không vá được startTowerFight:', e); }
    try { mod.patch('core/tower/climb', 'towerFightPreview', boc); } catch (e) { mod.log('không vá được towerFightPreview:', e); }
    try {
      mod.patch('core/combat/setup', 'taoTran', (goc) => (ta, dich, req, seed, dongMinh, fam) => {
        let dm = dongMinh;
        if (towerCtx) {
          dm = Array.isArray(dongMinh) ? dongMinh : [];
          themNguyenThan(towerCtx, ta, dm);
        }
        return goc(ta, dich, req, seed, dm, fam);
      });
    } catch (e) { mod.log('không vá được taoTran (nguyên thần chưa vào được Vô Nhai Uyên):', e); }
  },

  ready(tt, mod) {
    const K = () => tt.core['character/kinh_mach'];
    const namCan = () => ({ game: 500, trung_binh: 200, nhanh: 100, thu_nghiem: 10 })[mod.options.vien_man_nam] ?? 100;
    const tom = () => {
      const nv = tt.state().run?.nhanVat;
      if (!nv) return null;
      const co = !!nv.kinhMach?.manh?.some((m) => laCP(m.item));
      const thuanThuc = K().masteryOf(nv, idCP(nv));
      const nam = nv.kinhMach?.wornYears?.[idCP(nv)] ?? 0;
      const can = namCan();
      const vienMan = thuanThuc >= 1 && nam >= can;
      const p = vienMan ? 1 : Math.min(0.999, 0.5 * Math.min(1, Math.max(0, (thuanThuc - 0.5) / 0.5)) + 0.5 * Math.min(1, nam / can));
      const run = tt.state().run;
      return { tam: tamThanhOf(run), so: soOf(run), m: thuanThuc, co, nam, can, vienMan, suc: 0.25 + 0.75 * p, bac: vienMan ? 'Viên mãn' : K().masteryTier(thuanThuc), daLinhNgo: nv.kinhMach?.daLinhNgo?.some(laCP) };
    };

    // Bản lưu đã lĩnh ngộ từ trước: thử đổi sang vật phẩm Nghịch Thiên một lần mỗi lần mở trang (ngoài trận)
    let daThuDoi = false;
    const thuDoi = () => {
      if (daThuDoi) return;
      try {
        const run = tt.state().run;
        if (!run?.nhanVat || run.tran || !tamThanhOf(run) || idCP(run.nhanVat) !== ITEM) return;
        daThuDoi = true;
        tt.game.modAction('phan_than', 'doi_pham', {});
        const l = tt.state().run?.modData?.phan_than?.loi_bien_the;
        if (l) tt.ui.toast('Nguyên Thần Thứ Hai: chưa đổi được sang vật phẩm Nghịch Thiên: ' + l);
      } catch (e) { mod.log('thuDoi lỗi:', e); }
    };
    try { tt.subscribe(thuDoi); } catch { /* bỏ qua */ }
    setTimeout(thuDoi, 1500);

    if (mod.options.bao) {
      tt.on('combatStart', () => {
        const t = tom();
        if (t?.co) tt.ui.toast(`${t.so > 1 ? `${t.so} nguyên thần` : 'Nguyên thần thứ hai'} hiện ra: sức ${Math.round(t.suc * 100)}% bản thể (${t.bac})`);
      });
    }

    // Hộp nhỏ trong nút "Mod": tiến độ + hai nút
    const chay = (ten, args = {}) => {
      try { tt.game.modAction('phan_than', ten, args); return true; } catch (e) { tt.ui.toast(String(e?.message ?? e)); return false; }
    };
    const nhan = (t) => {
      if (!t || t.vienMan) return 'Đã Viên mãn';
      if (t.m < 0.999) return `Tăng tiến độ → ${['Nhập môn', 'Tiểu thành', 'Đại thành'][t.m < 0.58 ? 0 : t.m < 0.75 ? 1 : 2]}`;
      return 'Tăng tiến độ → Viên mãn';
    };
    const nhanTam = (t) => {
      if (!t || !t.daLinhNgo) return 'Nhất Khí Hóa Tam Thanh (cần Viên mãn)';
      if (t.tam) return `Nguyên thần vào trận: ${t.so}/3 (bấm để đổi)`;
      return t.vienMan ? 'Lĩnh ngộ Nhất Khí Hóa Tam Thanh' : 'Nhất Khí Hóa Tam Thanh (cần Viên mãn)';
    };
    // Dựng nội dung hộp trong nút Mod góc dưới phải
    const dung = (el, tt2) => {
      const chu = document.createElement('div');
      const hang = document.createElement('div');
      hang.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px';
      const bNhan = tt2.ui.kit.button({ text: 'Nhận công pháp', kind: 'flat', size: 'sm', onClick: () => chay('nhan_cong_phap') });
      const bTang = tt2.ui.kit.button({ text: 'Tăng tiến độ', kind: 'flat', size: 'sm', onClick: () => chay('tang_tien_do') });
      const bTam = tt2.ui.kit.button({ text: 'Nhất Khí Hóa Tam Thanh', kind: 'flat', size: 'sm', onClick: () => chay('tam_thanh') });
      hang.append(bNhan, bTang, bTam);
      el.append(chu, hang);
      const ve = () => {
        const t = tom();
        if (!t || !t.daLinhNgo) chu.textContent = 'Chưa lĩnh ngộ công pháp';
        else if (!t.co) chu.textContent = 'Chưa đặt lên kinh mạch';
        else chu.textContent = `${t.tam ? 'Nghịch Thiên · ' : ''}${t.bac} · ${t.so} nguyên thần · sức ${Math.round(t.suc * 100)}% · ${Math.floor(t.nam)}/${t.can} năm`;
        bTang.update({ text: nhan(t) });
        bTam.update({ text: nhanTam(t) });
      };
      ve();
      return tt2.subscribe(ve);
    };
    const o = mod.ui.addDock({
      id: 'phan_than',
      title: 'Nguyên Thần Thứ Hai',
      mount(el, tt2) { return dung(el, tt2); },
    });

    // ---- Nút nằm trong hàng nút đầu thẻ, ngay sau biểu tượng khóa ----
    // Game hay đổi tên nút (Khóa → Tháo/Dời → Vận chuyển/Vứt) nên không dò theo chữ: hàng nút = phần tử cha chứa từ 2 nút có chữ trở lên,
    // nút khóa = nút đầu tiên của hàng. Thẻ = tổ tiên nhỏ nhất chứa đúng một hàng như vậy và tên món.
    const norm = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
    const textBtns = (row) => [...row.children].filter((b) => b.tagName === 'BUTTON' && norm(b.textContent).length > 1);
    const headerRowOf = (b) => { const r = b.parentElement; return r && textBtns(r).length >= 2 ? r : null; };
    const rowsIn = (el) => new Set([...el.querySelectorAll('button')].map(headerRowOf).filter(Boolean));
    const TEN_CP = norm('Nguyên Thần Thứ Hai');
    const laTheCuaTa = (card) => { const t = norm(card.textContent); return t.includes(TEN_CP) && t.includes('tâm pháp'); };
    function chenNutLinhNgo() {
      if (!tt.state().run) return;
      const seen = new Set();
      for (const b of document.querySelectorAll('button')) {
        const row = headerRowOf(b);
        if (!row || seen.has(row)) continue; seen.add(row);
        if (row.querySelector('[data-pt-linhngo]')) continue;
        let card = row; let ok = false;
        for (let i = 0; i < 8 && card && !ok; i++) {
          card = card.parentElement;
          if (!card || rowsIn(card).size > 1) break; // quá thẻ: dừng
          ok = laTheCuaTa(card);
        }
        if (!ok) continue;
        const mau = textBtns(row)[0];
        const btn = mau.cloneNode(false);
        btn.removeAttribute('disabled'); btn.removeAttribute('title'); btn.removeAttribute('aria-label');
        btn.setAttribute('data-pt-linhngo', '1');
        btn.textContent = 'Lĩnh ngộ';
        btn.title = 'Lĩnh ngộ Nhất Khí Hóa Tam Thanh (cần Viên mãn)';
        btn.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          if (chay('tam_thanh', { chiLinhNgo: true })) tt.ui.toast('Đã lĩnh ngộ Nhất Khí Hóa Tam Thanh: Nghịch Thiên phẩm, 3 nguyên thần vào trận');
        });
        const khoa = [...row.children].find((x) => x.tagName === 'BUTTON') ?? mau; // nút đầu hàng = biểu tượng khóa
        khoa.after(btn);
      }
    }
    let raf = 0;
    new MutationObserver(() => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; try { chenNutLinhNgo(); } catch (e) { mod.log('chèn nút Lĩnh ngộ lỗi', e); } });
    }).observe(document.body, { childList: true, subtree: true });
    chenNutLinhNgo();

    // Thẻ và khung rê chuột của game vẫn ghi phẩm gốc (Địa) dù hook phẩm đã đổi, nên khi đã lĩnh ngộ Nhất Khí Hóa Tam Thanh
    // thì đổi luôn chữ "Địa phẩm" của công pháp này thành "Nghịch Thiên phẩm" (kèm màu phẩm 8) trong thẻ / khung đang hiện.
    const daTamThanh = () => { try { return !!tt.state().run?.modData?.phan_than?.tam_thanh; } catch { return false; } };
    const mauNT = () => { try { return getComputedStyle(document.documentElement).getPropertyValue('--pham-8').trim() || '#ffb02e'; } catch { return '#ffb02e'; } };
    function vaPhamNghichThien(root) {
      if (!root || root.nodeType !== 1 || !daTamThanh()) return;
      if (!(root.textContent ?? '').includes('Địa phẩm')) return;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const ds = []; let n;
      while ((n = w.nextNode())) if ((n.nodeValue ?? '').includes('Địa phẩm')) ds.push(n);
      for (const t of ds) {
        // chỉ đổi khi nút chữ nằm trong khung nhỏ có tên công pháp này (khung rê chuột hoặc thẻ), không đụng vào món khác
        let up = t.parentElement; let ok = false;
        for (let i = 0; i < 4 && up && !ok; i++) {
          const tx = up.textContent ?? '';
          ok = tx.length < 600 && norm(tx).includes(TEN_CP) && (tx.match(/(?:Phàm|Hoàng|Huyền|Địa|Thiên|Tiên|Thần|Nghịch Thiên) phẩm/g) ?? []).length === 1; // khung chỉ chứa đúng một nhãn phẩm
          if (!ok) up = up.parentElement;
        }
        if (!ok) continue;
        t.nodeValue = t.nodeValue.replace('Địa phẩm', 'Nghịch Thiên phẩm');
        const pe = t.parentElement;
        if (pe && (pe.textContent ?? '').trim() === 'Nghịch Thiên phẩm') pe.style.color = mauNT();
      }
    }
    let raf2 = 0;
    const cho2 = new Set();
    new MutationObserver((ds) => {
      for (const d of ds) {
        for (const x of d.addedNodes) if (x.nodeType === 1) cho2.add(x);
        if (d.type === 'characterData' && d.target.parentElement) cho2.add(d.target.parentElement);
      }
      if (raf2 || !cho2.size) return;
      raf2 = requestAnimationFrame(() => {
        raf2 = 0;
        const xs = [...cho2]; cho2.clear();
        for (const x of xs) { try { vaPhamNghichThien(x.isConnected ? x : null); } catch (e) { mod.log('đổi chữ phẩm lỗi', e); } }
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });

    tt.subscribe(() => {
      const t = tom();
      o.setValue(t?.co ? `${t.so}× ${Math.round(t.suc * 100)}%` : '');
    });
  },
});
