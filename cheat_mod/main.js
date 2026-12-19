// Cheat Mod: give linh thạch + give vật phẩm. Không có content/, chỉ có UI.
(window.tuTienMods ??= []).push({
  id: 'cheat_mod', // phải trùng id trong mod.yaml
  // Chỉ khi bật tùy chọn "dot_pha_chac" trong màn Mods thì mod mới đăng ký luật (và khi đó game khóa Giao đấu như mọi mod đổi luật).
  boot(tt, mod) {
    try {
      if (mod.options?.dot_pha_chac !== true) return;
      mod.modify('breakthroughChance', ({ value }) => {
        try { return JSON.parse(localStorage.getItem('mod:cheat_mod:dotpha') || '{}').chac ? 1 : value; } catch { return value; }
      });
    } catch { /* bỏ qua */ }
  },
  ready(tt, mod) {
    const STONES = [1000, 5000, 10000];
    const TYPE_NAMES = {
      '': 'Mọi loại', nghich_thien: 'Nghịch Thiên (phẩm 8)', bat_diet: 'Bất Diệt (mang qua kiếp)', dan_duoc: 'Đan dược', linh_duoc: 'Linh dược', nguyen_lieu: 'Nguyên liệu', yeu_tai: 'Yêu tài',
      cong_phap: 'Công pháp', phap_khi: 'Pháp khí', phu_luc: 'Phù lục', don_phuong: 'Đơn phương', tru_vat: 'Trữ vật',
      dung_cu: 'Dụng cụ', phuong_tien: 'Phương tiện', di_hoa: 'Dị hỏa', dac_san: 'Đặc sản', lenh_bai: 'Lệnh bài',
      tran_van: 'Trận văn', trung_thu: 'Trứng / thú', tran_ban: 'Trận bàn', khac: 'Khác',
    };
    const MAX_ROWS = 50;
    const fmt = (n) => Number(n).toLocaleString('vi-VN');
    const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
    const hasRun = () => !!tt.state().run;

    // ---- Tìm hàm core theo tên: thử module quen thuộc trước, không thấy thì dò toàn bộ tt.core ----
    function findCoreFn(name, preferred) {
      for (const k of preferred) {
        try { const f = tt.core[k]?.[name]; if (typeof f === 'function') return f; } catch { /* bỏ qua */ }
      }
      for (const k of Object.keys(tt.core)) {
        try { const f = tt.core[k]?.[name]; if (typeof f === 'function') return f; } catch { /* bỏ qua */ }
      }
      return null;
    }
    function fail(what, e) {
      console.error('[cheat_mod]', what, e);
      mod.log(what, e);
      tt.ui.toast(`${what}: ${e?.message ?? e}`);
    }

    // ---- Chạy lệnh qua hành động của mod (giao dịch như lệnh gốc: có lưu, hoàn tác khi lỗi, không tốn thời gian) ----
    // Không dùng game.dev nên kiếp chơi không bị đánh dấu "đã chỉnh tay".
    let pendingFn = null;
    let pendingErr = null;
    mod.addAction('run', (ctx) => {
      const f = pendingFn;
      pendingFn = null;
      try { f?.(ctx); } catch (e) { pendingErr = e; } // báo lỗi cho người bấm, không làm mod bị tắt
      return 'khong_tick';
    });
    function runAct(f) {
      pendingFn = f;
      pendingErr = null;
      tt.game.modAction('cheat_mod', 'run');
      const e = pendingErr;
      pendingErr = null;
      if (e) throw e;
    }
    function clearHandEdited() {
      if (!hasRun()) return tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)');
      try {
        runAct((ctx) => { ctx.run.devUsed = false; });
        tt.ui.toast('Đã xóa dấu "đã chỉnh tay" của kiếp này');
      } catch (e) { fail('Không xóa được dấu', e); }
    }

    // ---- Lệnh give ----
    function giveStones(n) {
      if (!hasRun()) return tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)');
      const addStones = findCoreFn('addStones', ['kernel/effects']);
      if (!addStones) return fail('Không cộng được linh thạch', 'không tìm thấy hàm addStones trong tuTien.core');
      try {
        runAct((ctx) => addStones(ctx, n));
        tt.ui.toast(`+${fmt(n)} linh thạch`);
      } catch (e) { fail('Không cộng được linh thạch', e); }
    }
    function giveItem(id, name, n) {
      if (!hasRun()) return tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)');
      const give = findCoreFn('giveItem', ['dev/dev', 'dev']);
      if (!give) return fail('Không give được', 'không tìm thấy hàm giveItem trong tuTien.core');
      try {
        runAct((ctx) => give(ctx, id, n));
        tt.ui.toast(`+${fmt(n)} ${name}`);
      } catch (e) { fail(`Không give được ${name} (${id})`, e); }
    }

    // Nghịch Thiên = phẩm 8; Bất Diệt = vật có nhãn theo_kiep (mang được sang kiếp sau)
    const SPECIAL = { nghich_thien: (it) => it.pham === 8, bat_diet: (it) => it.kiep };

    const CRAFTS = [['luyen_dan', 'Luyện đan'], ['che_phu', 'Luyện phù'], ['luyen_bao', 'Luyện bảo'], ['tran_phap', 'Trận pháp']];
    function giveCraftExp(nghe, label, n) {
      if (!hasRun()) return tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)');
      const vaoNghe = findCoreFn('vaoNghe', ['progress/luyen_che']);
      const them = findCoreFn('themKinhNghiem', ['progress/luyen_che']);
      if (!vaoNghe || !them) return fail(`Không cộng được kinh nghiệm ${label}`, 'không tìm thấy hàm luyện chế trong tuTien.core');
      try {
        let got = 0;
        runAct((ctx) => {
          const nv = ctx.run.nhanVat;
          vaoNghe(nv, nghe);
          got = them(nv.nghe[nghe], n);
        });
        tt.ui.toast(got > 0 ? `+${fmt(got)} kinh nghiệm ${label}` : `${label}: đã đầy kinh nghiệm bậc này, cần khảo hạch để lên bậc`);
      } catch (e) { fail(`Không cộng được kinh nghiệm ${label}`, e); }
    }

    const STATS = [['than_thuc', 'Thần thức'], ['ngo_tinh', 'Ngộ tính'], ['khi_van', 'Khí vận'], ['than_phap', 'Thân pháp'], ['can_cot', 'Căn cốt'], ['dao_tam', 'Đạo tâm']];
    const statNow = (k) => tt.state().run?.nhanVat.chiSo?.[k];
    function giveStat(k, label, n) {
      if (!hasRun()) return tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)');
      const setStat = findCoreFn('setStat', ['dev/dev', 'dev']);
      if (!setStat) return fail(`Không chỉnh được ${label}`, 'không tìm thấy hàm setStat trong tuTien.core');
      try {
        runAct((ctx) => setStat(ctx, k, Math.max(0, (ctx.run.nhanVat.chiSo[k] ?? 0) + n)));
        tt.ui.toast(`${n > 0 ? '+' : ''}${fmt(n)} ${label} (còn ${fmt(statNow(k) ?? 0)})`);
      } catch (e) { fail(`Không chỉnh được ${label}`, e); }
    }

    // ---- Tu vi: cộng vào tu vi hiện tại (không đổi mức cần của tiểu cảnh giới) ----
    function giveCultivation(n) {
      if (!hasRun()) return tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)');
      const addTuVi = findCoreFn('addTuVi', ['character/character']);
      if (!addTuVi) return fail('Không cộng được tu vi', 'không tìm thấy hàm addTuVi trong tuTien.core');
      try {
        runAct((ctx) => addTuVi(ctx, n));
        const nv = tt.state().run?.nhanVat;
        tt.ui.toast(`+${fmt(n)} tu vi (hiện ${fmt(nv?.tuVi ?? 0)})`);
      } catch (e) { fail('Không cộng được tu vi', e); }
    }
    function cultText() {
      const nv = tt.state().run?.nhanVat;
      if (!nv) return '-';
      let cap = '?';
      try { cap = fmt(tt.core['kernel/realms'].tuViCan(nv.canhGioi, nv.tieuCanhGioi)); } catch { /* bỏ qua */ }
      let name = '';
      try { name = tt.core['kernel/realms'].tenCanhGioi(nv.canhGioi, nv.tieuCanhGioi) + ': '; } catch { /* bỏ qua */ }
      return `${name}${fmt(nv.tuVi)} / ${cap}${nv.binhCanh ? ` (bình cảnh ${fmt(nv.binhCanh)})` : ''}`;
    }

    // ---- Đạo lữ / NPC: tìm theo tên, xem và cộng hảo cảm (−100 … +100) ----
    function npcRealmName(n) {
      try { return tt.core['kernel/realms'].tenCanhGioi(n.realm, n.stage); } catch { return ''; }
    }
    function npcAffinity(id) { return tt.state().run?.npc?.[id]?.haoCam; }
    function affinityLabel(h) {
      try { return tt.core['character/npc'].tenHaoCam(h); } catch { /* thử nơi khác */ }
      const f = findCoreFn('tenHaoCam', ['character/npc']);
      try { return f ? f(h) : ''; } catch { return ''; }
    }
    function findNpcs(query) {
      const run = tt.state().run;
      if (!run) return [];
      const find = findCoreFn('findLiveNpcs', ['dev/dev_npc']);
      return find ? find(run, query, 30) : [];
    }
    function giveAffinity(id, name, d) {
      if (!hasRun()) return tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)');
      const setAff = findCoreFn('setAffinity', ['dev/dev_npc']);
      if (!setAff) return fail('Không chỉnh được hảo cảm', 'không tìm thấy hàm setAffinity trong tuTien.core');
      try {
        runAct((ctx) => {
          const cur = ctx.run.npc?.[id]?.haoCam ?? 0;
          setAff(ctx, id, Math.max(-100, Math.min(100, cur + d)));
        });
        tt.ui.toast(`${name}: hảo cảm ${d > 0 ? '+' : ''}${d} (hiện ${npcAffinity(id) ?? '?'})`);
      } catch (e) { fail(`Không chỉnh được hảo cảm của ${name}`, e); }
    }

    // Đi tới chỗ NPC đang ở: tính slot bằng npcLocation rồi dịch chuyển tức thì (không tốn năm, bỏ sự kiện đang dở)
    function goToNpc(id, name) {
      if (!hasRun()) return tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)');
      const where = findCoreFn('npcLocation', ['character/npc_place']);
      const tele = findCoreFn('teleport', ['dev/dev']);
      if (!where || !tele) return fail('Không đi tới được', 'không tìm thấy hàm npcLocation / teleport trong tuTien.core');
      try {
        runAct((ctx) => {
          const n = ctx.run.npc?.[id];
          if (!n) throw new Error('không tìm thấy NPC này trong kiếp hiện tại');
          const slot = where(ctx, n);
          if (!slot) throw new Error('không xác định được chỗ NPC đang ở');
          tele(ctx, slot);
        });
        tt.ui.toast(`Đã tới chỗ ${name}`);
      } catch (e) { fail(`Không đi tới được chỗ ${name}`, e); }
    }

    // ---- Màu theo phẩm: lấy đúng màu game đang dùng (biến CSS --pham-N, hoặc class .pham-N) ----
    const phamColors = new Map();
    function phamColor(n) {
      if (!n) return '';
      if (phamColors.has(n)) return phamColors.get(n);
      let color = '';
      try {
        color = getComputedStyle(document.documentElement).getPropertyValue(`--pham-${n}`).trim();
        if (!color) { // game không khai biến thì đọc màu của class .pham-N
          const probe = document.createElement('span');
          probe.className = `pham-${n}`;
          probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
          document.body.append(probe);
          const c = getComputedStyle(probe).color;
          const base = getComputedStyle(document.body).color;
          probe.remove();
          if (c && c !== base) color = c;
        }
      } catch { /* không có thì để màu mặc định */ }
      if (color) phamColors.set(n, color); // chưa đọc được thì lần sau thử lại
      return color;
    }

    // ---- Túi đồ: thêm ô (ô thêm cộng vào nhanVat.oTuiThem), tự nâng lên số ô mặc định khi vào kiếp ----
    function bagCap() {
      const nv = tt.state().run?.nhanVat;
      if (!nv) return undefined;
      try { return tt.core['character/tui_do'].sucChua(nv, tt.content); } catch { return undefined; }
    }
    function addBagSlots(n, quiet) {
      if (!hasRun()) return tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)');
      const before = bagCap();
      try {
        runAct((ctx) => { const nv = ctx.run.nhanVat; nv.oTuiThem = Math.max(0, (nv.oTuiThem ?? 0) + n); });
        const after = bagCap();
        if (!quiet) tt.ui.toast(`+${fmt(n)} ô túi (${before ?? '?'} → ${after ?? '?'} ô)`);
        return after;
      } catch (e) { fail('Không thêm được ô túi', e); }
    }
    let bagTries = 0;
    function ensureBag() {
      const target = Math.floor(Number(mod.options.tui_mac_dinh ?? 200));
      const run = tt.state().run;
      if (!(target > 0) || !run || run.tran || bagTries >= 3) return;
      const cur = bagCap();
      if (cur == null || cur >= target) return;
      bagTries++;
      const after = addBagSlots(target - cur, true);
      if (after != null && after >= target) bagTries = 0; // đạt rồi, kiếp sau lại kiểm tra như thường
      else mod.log('Không nâng được túi đồ lên', target, 'ô; hiện', after);
    }
    let bagTimer = 0;
    const scheduleBag = () => { clearTimeout(bagTimer); bagTimer = setTimeout(ensureBag, 80); };
    tt.subscribe(scheduleBag);
    scheduleBag();

    // ---- Sắp xếp hành trang (dùng đúng hàm sắp xếp của game, không đổi số lượng đồ) ----
    const SORTS = [['grade_desc', 'Bậc cao trước'], ['grade_asc', 'Bậc thấp trước'], ['kind', 'Loại'], ['name', 'Tên'], ['price_desc', 'Giá cao trước']];
    const SKEY_SORT = 'mod:cheat_mod:sapxep';
    const sortCfg = { key: 'grade_desc', bag: false };
    try {
      const sv = JSON.parse(localStorage.getItem(SKEY_SORT) || 'null');
      if (sv && typeof sv === 'object') {
        if (SORTS.some(([k]) => k === sv.key)) sortCfg.key = sv.key;
        sortCfg.bag = !!sv.bag;
      }
    } catch { /* dùng mặc định */ }
    function saveSortCfg() { try { localStorage.setItem(SKEY_SORT, JSON.stringify(sortCfg)); } catch { /* bỏ qua */ } }
    const sortLabel = () => SORTS.find(([k]) => k === sortCfg.key)?.[1] ?? sortCfg.key;
    const errText = (r) => (typeof r === 'string' ? r : r?.message ?? r?.loi ?? r?.error ?? JSON.stringify(r));
    // ctx của hành động mod đã có run; thiếu content thì bổ sung để hàm của game dùng được
    const withContent = (ctx) => (ctx.content ? ctx : Object.assign(Object.create(ctx), { content: tt.content }));

    // Khi đang mở một màn chờ (như động phủ) game từ chối lệnh của mod: lúc đó sắp xếp trực tiếp trên dữ liệu đang chạy (chỉ đổi thứ tự túi).
    function runOrDirect(fn) {
      try { runAct(fn); return 'act'; } catch (e) {
        const msg = String(e?.message ?? e);
        if (!/encounter|trạng thái chờ|chờ|dang cho/i.test(msg)) throw e;
        fn(withContent(tt.state()));
        return 'direct';
      }
    }

    function sortBag(quiet) {
      if (!hasRun()) { if (!quiet) tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)'); return; }
      const f = tt.core['character/tui_do']?.sapXepTui;
      if (typeof f !== 'function') return quiet ? undefined : fail('Không sắp xếp được hành trang', 'không tìm thấy hàm sapXepTui trong tuTien.core');
      try {
        let res;
        runOrDirect((ctx) => { res = f(withContent(ctx), sortCfg.key); });
        if (res) { if (!quiet) tt.ui.toast(`Không sắp xếp được: ${errText(res)}`); return; }
        if (!quiet) tt.ui.toast(`Đã sắp xếp hành trang: ${sortLabel()}`);
      } catch (e) { if (!quiet) fail('Không sắp xếp được hành trang', e); else mod.log('Tự sắp xếp hành trang lỗi', e); }
    }

    // Tự sắp xếp: chỉ khi mở bảng Nhân vật (có hành trang). Theo dõi trạng thái mở của bảng, thấy vừa mở là xếp.
    let charWasOpen = false;
    setInterval(() => {
      let open = false;
      try { open = !!mod.ui.gamePanel('character'); } catch { /* không đọc được thì coi như đóng */ }
      const justOpened = open && !charWasOpen;
      charWasOpen = open;
      if (!justOpened || !sortCfg.bag) return;
      const go = () => { const run = tt.state().run; if (run && !run.tran) sortBag(true); };
      setTimeout(go, 30);
      setTimeout(go, 350); // lần hai phòng khi bảng vừa mở còn đang nạp dữ liệu
    }, 200);

    // ---- Danh sách vật phẩm (lọc theo tên không dấu / id / loại) ----
    let allItems = null;
    const items = () => (allItems ??= [...tt.content.items.values()].map((d) => ({
      id: d.id, ten: d.ten ?? d.id, loai: d.loai, pham: d.pham_cap ?? 0, kiep: !!d.theo_kiep, key: norm(`${d.ten ?? ''} ${d.id}`),
    })).sort((a, b) => a.pham - b.pham || a.ten.localeCompare(b.ten, 'vi')));

    // ---- Trạng thái khung + đóng khung (bấm lại CM thì đóng) ----
    let panelOpen = false;
    let panelEl = null;
    function closePanel() {
      // 1) API của game/mod nếu có
      for (const o of [mod.ui, tt.ui]) {
        for (const fn of ['closePanel', 'hidePanel', 'close']) {
          try { if (typeof o?.[fn] === 'function') { o[fn]('cheat'); if (!panelOpen) return; } } catch { /* thử cách khác */ }
        }
      }
      try { if (typeof mod.ui?.togglePanel === 'function') { mod.ui.togglePanel('cheat'); if (!panelOpen) return; } } catch { /* thử cách khác */ }
      // 2) Bấm nút đóng của khung (tìm từ nội dung khung đi ngược lên)
      try {
        let node = panelEl;
        for (let i = 0; node && i < 6; i++, node = node.parentElement) {
          const btn = [...node.querySelectorAll('button,[role="button"]')].find((b) => {
            const t = `${b.textContent} ${b.getAttribute('aria-label') ?? ''} ${b.title ?? ''}`.trim().toLowerCase();
            return /^[×✕✖xX]$/.test(b.textContent.trim()) || /\b(đóng|dong|close)\b/.test(t);
          });
          if (btn) { btn.click(); if (!panelOpen) return; }
        }
      } catch { /* thử cách khác */ }
      // 3) Phím Esc
      for (const target of [document.activeElement, document, window]) {
        try { target?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true })); } catch { /* bỏ qua */ }
        if (!panelOpen) return;
      }
    }

    // Bấm ra ngoài vùng bảng thì đóng bảng (như bấm dấu X)
    let panelOpenedAt = 0;
    function panelRoot() {
      // đi ngược từ nội dung lên, dừng trước phần tử phủ gần kín màn hình (lớp nền mờ)
      let node = panelEl, root = panelEl;
      while (node && node.parentElement && node.parentElement !== document.body) {
        const r = node.parentElement.getBoundingClientRect();
        if (r.width >= innerWidth * 0.95 && r.height >= innerHeight * 0.95) break;
        node = node.parentElement;
        root = node;
      }
      return root;
    }
    document.addEventListener('click', (e) => {
      if (!panelOpen || !panelEl || !panelEl.isConnected) return;
      if (Date.now() - panelOpenedAt < 300) return; // bỏ qua cú bấm vừa mở bảng
      const t = e.target;
      if (!(t instanceof Node) || !t.isConnected) return; // phần tử vừa bị gỡ khỏi trang, không chắc là bấm ngoài
      if (panelRoot().contains(t) || (typeof fab !== 'undefined' && fab.contains(t))) return;
      closePanel();
    }, true);

    // ---- Nội dung khung ----
    // ======================================================================
    // Ý CẢNH + NGỰ LINH (bản 4.0). Cấu trúc dữ liệu được DÒ lúc chạy; nút "Dò cấu trúc" xuất báo cáo để chỉnh tiếp.
    // ======================================================================
    const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    const mk = (tag, s) => { const n = document.createElement(tag); if (s) n.style.cssText = s; return n; };
    const copyText = (t) => { try { navigator.clipboard.writeText(t); return true; } catch { return false; } };
    const getAt = (root, path) => path.reduce((o, k) => (o == null ? o : o[k]), root);
    const contentMaps = () => { try { return Object.entries(tt.content).filter(([, v]) => v instanceof Map); } catch { return []; } };

    // ---- Ý cảnh ----
    const INTENTS = [['kim', 'Kim ý'], ['moc', 'Mộc ý'], ['thuy', 'Thủy ý'], ['hoa', 'Hỏa ý'], ['tho', 'Thổ ý'], ['loi', 'Lôi ý'], ['bang', 'Băng ý'], ['phong', 'Phong ý'], ['am', 'Ám ý'], ['vo_sac', 'Hư vô ý'], ['kiem', 'Kiếm ý'], ['the', 'Thể ý'], ['sat', 'Sát ý'], ['tu_bi', 'Từ bi ý'], ['dao', 'Đao ý'], ['trong', 'Trọng ý'], ['am_khi', 'Châm ý'], ['ngu', 'Ngự ý']];
    const INTENT_KEYS = INTENTS.map(([k]) => k);
    const PTS_FIELDS = ['points', 'diem', 'pts', 'value', 'v', 'total'];
    const readPts = (v) => (typeof v === 'number' ? v : isObj(v) ? Number(v[PTS_FIELDS.find((f) => typeof v[f] === 'number')] ?? 0) : 0);
    function writePts(o, k, n) {
      const v = o[k];
      if (isObj(v)) { const f = PTS_FIELDS.find((x) => typeof v[x] === 'number') ?? 'points'; v[f] = n; } else o[k] = n;
    }
    // Tìm đối tượng lưu điểm ý cảnh trong nhân vật: một object có ≥3 khóa là khóa ý cảnh, giá trị là số (hoặc object chứa số)
    function findIntentStore(nv) {
      const seen = new Set();
      let best = null;
      const look = (o, d) => {
        if (!isObj(o) || seen.has(o) || d > 3) return;
        seen.add(o);
        const ks = Object.keys(o);
        const hit = ks.filter((k) => INTENT_KEYS.includes(k));
        if (hit.length >= 3 && hit.every((k) => typeof o[k] === 'number' || (isObj(o[k]) && PTS_FIELDS.some((f) => typeof o[k][f] === 'number')))) { best ??= o; return; }
        for (const k of ks) look(o[k], d + 1);
      };
      look(nv, 0);
      return best;
    }
    const activeIntentNow = () => { try { const nv = tt.state().run?.nhanVat; return nv ? tt.core['progress/intent']?.activeIntent?.(nv) : null; } catch { return null; } };
    function setIntent(key, label, n, mode) {
      if (!hasRun()) return tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)');
      try {
        let how = 'trực tiếp';
        runOrDirect((ctx) => {
          const nv = ctx.run.nhanVat;
          const store = findIntentStore(nv);
          if (store) {
            const cur = key in store ? readPts(store[key]) : 0;
            if (!(key in store) && Object.values(store).some(isObj)) throw new Error('chưa có mục cho ý cảnh này, hãy dùng thử ý cảnh khác trước');
            writePts(store, key, Math.max(0, mode === 'set' ? n : cur + n));
            return;
          }
          // Không thấy chỗ lưu: dùng hiệu ứng gốc y_canh nếu tìm được hàm chạy hiệu ứng
          const run = findCoreFn('applyEffect', ['kernel/effects']) || findCoreFn('applyEffects', ['kernel/effects']) || findCoreFn('runEffect', ['kernel/effects']);
          if (!run) throw new Error('không tìm thấy nơi lưu điểm ý cảnh (bấm "Dò cấu trúc" rồi gửi báo cáo)');
          how = 'hiệu ứng game';
          try { run(withContent(ctx), { y_canh: { loai: key, diem: n } }); } catch { run(withContent(ctx), [{ y_canh: { loai: key, diem: n } }]); }
        });
        tt.ui.toast(`${label}: ${mode === 'set' ? 'đặt' : 'cộng'} ${fmt(n)} điểm (${how})`);
      } catch (e) { fail(`Không chỉnh được ${label}`, e); }
    }

    // ---- Ngự linh ----
    const FAM_KEY = /famil|ngu_?linh|linh_?thu|thu_?ngu|\bpets?\b|khoi_?loi|beast|bay_thu/i;
    const SKIP_KEY = /^(npc|the_gioi|world|map|ban_do|log|history)$/i;
    function findFamLists(run) {
      const out = [];
      const seen = new Set();
      const walk = (o, path, d) => {
        if (!o || typeof o !== 'object' || seen.has(o) || d > 2) return;
        seen.add(o);
        for (const k of Object.keys(o)) {
          const v = o[k];
          if (!v || typeof v !== 'object' || SKIP_KEY.test(k)) continue;
          const p = path.concat(k);
          if (FAM_KEY.test(k)) {
            if (Array.isArray(v) && v.length && v.every(isObj)) { out.push({ path: p, kind: 'arr' }); continue; }
            if (isObj(v)) { const vals = Object.values(v); if (vals.length && vals.every(isObj)) { out.push({ path: p, kind: 'map' }); continue; } }
          }
          walk(v, p, d + 1);
        }
      };
      walk(run?.nhanVat, ['nhanVat'], 0);
      walk(run, [], 1);
      const uniq = new Map();
      for (const c of out) uniq.set(c.path.join('.'), c);
      return [...uniq.values()];
    }
    const famEntries = (cont) => (Array.isArray(cont) ? cont.map((v, i) => [i, v]) : Object.entries(cont ?? {}));
    const NAME_F = ['ten', 'name', 'biet_danh', 'nickname', 'ten_goi'];
    const enemyMap = () => { const m = contentMaps().find(([, v]) => { const f = v.keys().next().value; return typeof f === 'string' && f.startsWith('enemy.'); }); return m?.[1] ?? null; };
    const KIND_NAMES = { khoi_loi: 'Khôi lỗi', thi: 'Thi', hon: 'Hồn / quỷ', trung: 'Cổ / trùng' };
    function famTemplates() {
      const m = enemyMap();
      if (!m) return [];
      return [...m.values()].filter((e) => e.ngu_linh).map((e) => ({ id: e.id, ten: e.ten ?? e.id, kind: typeof e.ngu_linh === 'string' ? e.ngu_linh : Array.isArray(e.ngu_linh) ? e.ngu_linh[0] : 'thu' }));
    }
    const kindName = (k) => KIND_NAMES[k] ?? 'Linh thú / thú ngự';
    const STAT_F = /canh_?gioi|realm|stage|bac|tier|cap_?do|level|cap$/i;
    function famInfo(o, k) {
      const em = enemyMap();
      let tpl = null;
      if (em) {
        for (const v of Object.values(o)) {
          if (typeof v !== 'string') continue;
          tpl = em.get(v) ?? em.get(`enemy.${v}`) ?? null;
          if (tpl) break;
        }
      }
      const nick = NAME_F.map((f) => o[f]).find((v) => typeof v === 'string');
      const kindKey = tpl ? (typeof tpl.ngu_linh === 'string' ? tpl.ngu_linh : Array.isArray(tpl.ngu_linh) ? tpl.ngu_linh[0] : 'thu')
        : (Object.values(o).find((v) => typeof v === 'string' && KIND_NAMES[v]) ?? 'thu');
      const stats = Object.entries(o).filter(([f, v]) => (typeof v === 'number' || (typeof v === 'string' && v.length < 16)) && STAT_F.test(f)).slice(0, 3).map(([f, v]) => `${f} ${v}`);
      const title = nick ?? tpl?.ten ?? `Ngự linh #${k}`;
      const sub = [tpl && tpl.ten !== nick ? `Mẫu: ${tpl.ten}` : null, kindName(kindKey), ...stats].filter(Boolean).join(' · ');
      return { title: `#${k} ${title}`, sub, kind: kindKey };
    }
    function famEdit(path, key, fn, okMsg) {
      if (!hasRun()) return tt.ui.toast('Chưa vào game (chưa có kiếp đang chơi)');
      try {
        runOrDirect((ctx) => {
          const cont = getAt(ctx.run, path);
          if (!cont) throw new Error('không còn danh sách ngự linh này');
          fn(cont, key, ctx);
        });
        if (okMsg) tt.ui.toast(okMsg);
        return true;
      } catch (e) { fail('Không sửa được ngự linh', e); return false; }
    }

    // ---- Ô chọn theo từng trường của ngự linh ----
    const FAM_KINDS = [['linh_thu', 'Linh thú / thú ngự'], ['khoi_loi', 'Khôi lỗi'], ['thi', 'Thi'], ['hon', 'Hồn / quỷ'], ['trung', 'Cổ / trùng']];
    const ELEMENTS = [['kim', 'Kim'], ['moc', 'Mộc'], ['thuy', 'Thủy'], ['hoa', 'Hỏa'], ['tho', 'Thổ'], ['loi', 'Lôi'], ['bang', 'Băng'], ['phong', 'Phong'], ['am', 'Ám'], ['vo_sac', 'Vô sắc']];
    const GOOD_PASSIVES = 'might tough agile vanguard executioner counter_element bloodrage double_strike mana_drain venom regen resolve pressure_ward unyielding pack lone_wolf loyal attune guardian sync glutton gifted treasure insight essence devour sovereign prodigy bloodline'.split(' ');
    const BAD_PASSIVES = 'timid frail sluggish fragile unruly picky slow_heal dull'.split(' ');
    const chieuMap = () => { const m = contentMaps().find(([, v]) => { const f = v.keys().next().value; return typeof f === 'string' && f.startsWith('chieu.'); }); return m?.[1] ?? null; };
    const TRAIT_NAMES = { giap_da: 'Giáp đá', hoi_sinh: 'Hồi sinh', tron_chay: 'Trốn chạy', goi_bay: 'Gọi bầy', phan_chan: 'Phản chấn', hut_huyet: 'Hút huyết', hu_anh: 'Hư ảnh', cuong_bao: 'Cuồng bạo', phan_than: 'Phân thân', niet_ban: 'Niết bàn', nguyen_to: 'Nguyên tố', tu_bao: 'Tự bạo', cau_vien: 'Cầu viện', ket_tran: 'Kết trận', kiem_y: 'Kiếm ý', bay_dan: 'Bầy đàn', ho_chu: 'Hộ chủ', dong_tam: 'Đồng tâm' };
    const TIER_GOOD = ['Hoàng', 'Huyền', 'Địa', 'Thiên', 'Tiên'];
    const TIER_BAD = ['Nhẹ', 'Vừa', 'Nặng'];
    const TEMPERS = [['hien', 'Hiền'], ['nghich', 'Nghịch'], ['kieu', 'Kiêu'], ['nhat', 'Nhát'], ['tham_an', 'Tham ăn']];
    const APT_NAMES = { 1: 'Phàm huyết (×0,6)', 2: 'Linh huyết (×0,8)', 3: 'Dị huyết (×1)', 4: 'Chân huyết (×1,25)', 5: 'Thần huyết (×1,6)', 6: 'Thánh huyết (×2)' };
    // Bảng dòng đặc tính lấy từ game lúc chạy (tên, nhóm, dòng cố định một phẩm); thiếu thì dùng danh sách dự phòng
    function passiveTable() {
      try {
        const P = tt.core['familiar/passive']?.PASSIVES;
        if (P && typeof P === 'object') return Object.entries(P).map(([id, d]) => ({ id, ten: d.ten ?? id, bad: d.group === 'bad', fixed: d.fixedTier }));
      } catch { /* dùng dự phòng */ }
      return [...GOOD_PASSIVES.map((id) => ({ id, ten: id, bad: false })), ...BAD_PASSIVES.map((id) => ({ id, ten: id, bad: true }))];
    }
    function traitIds() {
      let banned = [];
      try { banned = tt.core['familiar/types']?.FAMILIAR_BANNED_TRAITS ?? []; } catch { /* bỏ qua */ }
      return Object.keys(TRAIT_NAMES).filter((id) => !banned.includes(id));
    }
    const nameOfId = (id) => {
      if (TRAIT_NAMES[id]) return TRAIT_NAMES[id];
      for (const [, m] of contentMaps()) { const d = m.get(id); if (d?.ten) return d.ten; }
      return '';
    };
    function allFamValues(field) {
      const set = new Set();
      try {
        for (const l of findFamLists(tt.state().run)) for (const [, o] of famEntries(getAt(tt.state().run, l.path))) {
          const v = o[field];
          if (typeof v === 'string') set.add(v);
          else if (Array.isArray(v)) for (const x of v) { if (typeof x === 'string') set.add(x); else if (isObj(x) && typeof x.id === 'string') set.add(x.id); }
        }
      } catch { /* bỏ qua */ }
      return [...set];
    }
    function selectWidget(options, cur) {
      const sel = mk('select', 'flex:1;min-width:0;padding:4px');
      const list = options.some(([v]) => v === cur) || cur == null ? options : [...options, [cur, `${cur} (hiện tại)`]];
      for (const [v, l] of list) sel.append(new Option(l, String(v)));
      sel.value = String(cur);
      return sel;
    }
    // Danh sách chip: bấm × để bỏ, gõ để tìm rồi bấm kết quả để thêm
    function chipEditor(initial, provider, allowFree) {
      let items = [...initial];
      const wrap = mk('div', 'flex:1;min-width:0');
      const chips = mk('div', 'display:flex;flex-wrap:wrap;gap:4px;margin-bottom:4px');
      const q = mk('input', 'width:100%;padding:4px;box-sizing:border-box');
      q.placeholder = allowFree ? 'Gõ tên / id để tìm, Enter để thêm đúng như gõ' : 'Gõ tên / id để tìm rồi bấm để thêm';
      const res = mk('div', 'display:flex;flex-direction:column;gap:2px;max-height:24vh;overflow:auto;margin-top:2px;font-size:12px');
      const drawChips = () => {
        chips.replaceChildren();
        if (!items.length) { const e = mk('span', 'opacity:.6;font-size:12px'); e.textContent = '(trống)'; chips.append(e); }
        items.forEach((id, i) => {
          const c = mk('span', 'display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:10px;background:#8883;font-size:12px');
          const t = mk('span'); const nm = nameOfId(id); t.textContent = nm ? `${nm}` : id; t.title = id;
          const x = mk('span', 'cursor:pointer;opacity:.7'); x.textContent = '×';
          x.onclick = () => { items.splice(i, 1); drawChips(); };
          c.append(t, x); chips.append(c);
        });
      };
      const add = (id) => { if (!items.includes(id)) items.push(id); drawChips(); q.value = ''; res.replaceChildren(); };
      const search = () => {
        res.replaceChildren();
        const kw = norm(q.value.trim());
        const found = provider(kw).slice(0, 30);
        for (const { id, label } of found) {
          const b = mk('div', 'cursor:pointer;padding:3px 6px;border-radius:4px;background:#8882');
          b.textContent = label ? `${label} — ${id}` : id;
          b.onclick = () => add(id);
          res.append(b);
        }
      };
      q.oninput = search;
      q.onfocus = search;
      q.onkeydown = (e) => { if (e.key === 'Enter' && allowFree && q.value.trim()) add(q.value.trim()); };
      wrap.append(chips, q, res);
      drawChips();
      return { el: wrap, get: () => items };
    }
    function passiveEditor(initial) {
      const table = passiveTable();
      const items = initial.map((x) => ({ ...x }));
      const wrap = mk('div', 'flex:1;min-width:0');
      const list = mk('div', 'display:flex;flex-direction:column;gap:6px;margin-bottom:4px');
      const defOf = (id) => table.find((t) => t.id === id) ?? { id, ten: id, bad: false };
      const draw = () => {
        list.replaceChildren();
        items.forEach((p, i) => {
          const r = mk('div', 'display:flex;gap:4px;align-items:center;flex-wrap:wrap');
          const opts = [['', '— Dòng tốt —'].slice(0, 0), ...table.filter((t) => !t.bad).map((t) => [t.id, `${t.ten}`]), ...table.filter((t) => t.bad).map((t) => [t.id, `${t.ten} (xấu)`])].filter((x) => x.length);
          const sel = selectWidget(opts, p.id);
          const tier = mk('select', 'padding:4px');
          const fillTier = () => {
            const d = defOf(p.id);
            const names = d.bad ? TIER_BAD : TIER_GOOD;
            tier.replaceChildren();
            names.forEach((n, t) => tier.append(new Option(n, String(t))));
            if (!names[p.tier]) tier.append(new Option(`bậc ${p.tier}`, String(p.tier)));
            tier.value = String(p.tier ?? 0);
          };
          sel.onchange = () => { p.id = sel.value; const d = defOf(p.id); const max = (d.bad ? TIER_BAD : TIER_GOOD).length - 1; if (d.fixed != null) p.tier = d.fixed; else if (p.tier > max) p.tier = max; fillTier(); };
          tier.onchange = () => { p.tier = Number(tier.value); };
          fillTier();
          const x = mk('span', 'cursor:pointer;padding:0 6px'); x.textContent = '×'; x.title = 'Bỏ dòng này'; x.onclick = () => { items.splice(i, 1); draw(); };
          r.append(sel, tier, x); list.append(r);
        });
        if (!items.length) { const e = mk('span', 'opacity:.6;font-size:12px'); e.textContent = '(trống)'; list.append(e); }
      };
      const addBtn = mk('button', 'padding:4px 8px'); addBtn.textContent = '+ Thêm dòng';
      addBtn.onclick = () => { const t = table.find((x) => !x.bad) ?? { id: 'might' }; items.push({ id: t.id, tier: t.fixed ?? 0 }); draw(); };
      const note = mk('div', 'font-size:12px;opacity:.7;margin-top:2px'); note.textContent = 'Mỗi con tối đa 4 dòng. Bậc dòng tốt: Hoàng → Tiên; dòng xấu: Nhẹ → Nặng.';
      wrap.append(list, addBtn, note);
      draw();
      return { el: wrap, get: () => items.map((p) => ({ id: p.id, tier: Number(p.tier) || 0 })) };
    }
    // Chọn một id (tìm theo tên / id), trả { el, get }
    function singlePicker(provider, cur, labelOf, onPick) {
      let val = cur;
      const wrap = mk('div', 'flex:1;min-width:120px');
      const shown = mk('div', 'padding:4px;border:1px solid #8886;border-radius:4px;cursor:pointer;word-break:break-all;font-size:12px');
      const q = mk('input', 'width:100%;padding:4px;box-sizing:border-box;display:none;margin-top:2px');
      const res = mk('div', 'display:flex;flex-direction:column;gap:2px;max-height:22vh;overflow:auto;margin-top:2px;font-size:12px');
      const drawShown = () => { const nm = labelOf(val); shown.textContent = nm ? `${nm} — ${val}` : String(val || '(chưa chọn)'); };
      const search = () => {
        res.replaceChildren();
        const kw = norm(q.value.trim());
        for (const { id, label } of provider(kw).slice(0, 30)) {
          const b = mk('div', 'cursor:pointer;padding:3px 6px;border-radius:4px;background:#8882');
          b.textContent = label ? `${label} — ${id}` : id;
          b.onclick = () => { val = id; onPick?.(id); drawShown(); q.style.display = 'none'; res.replaceChildren(); };
          res.append(b);
        }
      };
      shown.onclick = () => { q.style.display = q.style.display === 'none' ? '' : 'none'; if (q.style.display === '') { q.value = ''; q.focus(); search(); } else res.replaceChildren(); };
      q.oninput = search;
      q.placeholder = 'Gõ tên / id để tìm';
      wrap.append(shown, q, res);
      drawShown();
      return { el: wrap, get: () => val };
    }
    const skillProvider = (kw) => {
      const cm = chieuMap();
      const out = [];
      if (cm) for (const [id, d] of cm) { if (!kw || norm(id).includes(kw) || norm(d?.ten ?? '').includes(kw)) { out.push({ id, label: d?.ten ?? '' }); if (out.length >= 30) break; } }
      return out;
    };
    const traitProvider = (kw) => traitIds().filter((id) => !kw || norm(id).includes(kw) || norm(TRAIT_NAMES[id] ?? '').includes(kw)).map((id) => ({ id, label: TRAIT_NAMES[id] ?? '' }));
    function insightEditor(initial) {
      const items = initial.map((x) => ({ ...x }));
      const wrap = mk('div', 'flex:1;min-width:0');
      const list = mk('div', 'display:flex;flex-direction:column;gap:8px;margin-bottom:4px');
      const draw = () => {
        list.replaceChildren();
        items.forEach((it, i) => {
          const r = mk('div', 'display:flex;gap:4px;align-items:flex-start;flex-wrap:wrap;border-bottom:1px dashed #8884;padding-bottom:6px');
          const kind = selectWidget([['skill', 'Chiêu'], ['trait', 'Đặc tính']], it.kind);
          kind.style.flex = '0 0 auto';
          kind.onchange = () => { it.kind = kind.value; if (it.kind === 'trait') delete it.tier; else it.tier ??= 1; it.id = ''; draw(); };
          const pick = singlePicker(it.kind === 'trait' ? traitProvider : skillProvider, it.id, nameOfId, (id) => { it.id = id; });
          const orig = pick.get;
          Object.defineProperty(it, '_get', { value: orig, enumerable: false, configurable: true });
          r.append(kind, pick.el);
          if (it.kind === 'skill') {
            const t = selectWidget([[1, 'Bậc 1'], [2, 'Bậc 2'], [3, 'Bậc 3']], it.tier ?? 1);
            t.style.flex = '0 0 auto'; t.onchange = () => { it.tier = Number(t.value); };
            r.append(t);
          }
          const x = mk('span', 'cursor:pointer;padding:4px 6px'); x.textContent = '×'; x.onclick = () => { items.splice(i, 1); draw(); };
          r.append(x); list.append(r);
        });
        if (!items.length) { const e = mk('span', 'opacity:.6;font-size:12px'); e.textContent = '(không có lựa chọn nào đang chờ)'; list.append(e); }
      };
      const addBtn = mk('button', 'padding:4px 8px'); addBtn.textContent = '+ Thêm lựa chọn';
      addBtn.onclick = () => { items.push({ kind: 'skill', id: '', tier: 1 }); draw(); };
      wrap.append(list, addBtn);
      draw();
      return { el: wrap, get: () => items.map((it) => { const o = { kind: it.kind, id: it._get ? it._get() : it.id }; if (it.kind === 'skill') o.tier = it.tier ?? 1; return o; }).filter((o) => o.id) };
    }
    function elementsEditor(v) {
      const wrap = mk('div', 'flex:1;min-width:0;display:grid;grid-template-columns:repeat(2,1fr);gap:4px');
      const ins = {};
      for (const [k, label] of ELEMENTS) {
        const r = mk('label', 'display:flex;align-items:center;gap:4px;font-size:12px');
        const t = mk('span', 'width:40px'); t.textContent = label;
        const i = mk('input', 'flex:1;min-width:0;padding:3px'); i.type = 'number'; i.min = '0'; i.step = 'any'; i.value = String(v[k] ?? 0);
        ins[k] = i; r.append(t, i); wrap.append(r);
      }
      const extra = Object.keys(v).filter((k) => !ELEMENTS.some(([e]) => e === k));
      return { el: wrap, get: () => { const o = {}; for (const [k] of ELEMENTS) { const n = Number(ins[k].value); if (!Number.isFinite(n) || n < 0) throw new Error('Lượng tu vi theo hệ phải là số từ 0'); if (n > 0) o[k] = n; } for (const k of extra) o[k] = v[k]; return o; } };
    }
    function tiersEditor(v) {
      const wrap = mk('div', 'flex:1;min-width:0;display:flex;flex-direction:column;gap:4px');
      const sels = {};
      for (const id of Object.keys(v)) {
        const r = mk('div', 'display:flex;gap:4px;align-items:center;font-size:12px');
        const t = mk('span', 'flex:1;min-width:0;word-break:break-all'); t.textContent = nameOfId(id) || id;
        const s2 = selectWidget([[1, 'Bậc 1'], [2, 'Bậc 2'], [3, 'Bậc 3']], v[id]);
        s2.style.flex = '0 0 auto'; sels[id] = s2; r.append(t, s2); wrap.append(r);
      }
      if (!Object.keys(v).length) { const e = mk('span', 'opacity:.6;font-size:12px'); e.textContent = '(trống)'; wrap.append(e); }
      return { el: wrap, get: () => Object.fromEntries(Object.entries(sels).map(([id, s2]) => [id, Number(s2.value)])) };
    }
    // Trả về { el, get } cho các trường đã biết, null nếu dùng ô nhập thường
    function famWidget(f, v) {
      const wrapSel = (sel) => ({ el: sel, get: () => sel.value });
      if (f === 'kind' && typeof v === 'string') return wrapSel(selectWidget(FAM_KINDS, v));
      if (f === 'element' && typeof v === 'string') return wrapSel(selectWidget(ELEMENTS, v));
      if (f === 'aptitude' && typeof v === 'number') { const s2 = selectWidget([1, 2, 3, 4, 5, 6].map((n) => [n, APT_NAMES[n]]), v); return { el: s2, get: () => Number(s2.value) }; }
      if (f === 'template' && typeof v === 'string') {
        const t = famTemplates();
        const opts = t.map((x) => [x.id, `${x.ten} (${kindName(x.kind)})`]);
        if (opts.length) return wrapSel(selectWidget(opts, v));
      }
      if (f === 'temper' && typeof v === 'string') return wrapSel(selectWidget(TEMPERS, v));
      if (f === 'bondTrait' && typeof v === 'string') return wrapSel(selectWidget([['ho_chu', 'Hộ chủ'], ['dong_tam', 'Đồng tâm']], v));
      if ((f === 'skills' || f === 'sealSkills') && Array.isArray(v) && v.every((x) => typeof x === 'string')) {
        const cm = chieuMap();
        const provider = (kw) => {
          const out = [];
          if (cm) for (const [id, d] of cm) { if (!kw || norm(id).includes(kw) || norm(d?.ten ?? '').includes(kw)) { out.push({ id, label: d?.ten ?? '' }); if (out.length >= 30) break; } }
          return out;
        };
        return chipEditor(v, provider, false);
      }
      if (f === 'traits' && Array.isArray(v) && v.every((x) => typeof x === 'string')) {
        const provider = (kw) => traitIds().filter((id) => !kw || norm(id).includes(kw) || norm(TRAIT_NAMES[id] ?? '').includes(kw)).map((id) => ({ id, label: TRAIT_NAMES[id] ?? '' }));
        return chipEditor(v, provider, true);
      }
      if (f === 'pendingInsight' && Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === 'string')) return insightEditor(v);
      if (f === 'feedElements' && isObj(v)) return elementsEditor(v);
      if (f === 'skillTiers' && isObj(v)) return tiersEditor(v);
      if (f === 'passives' && Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === 'string')) return passiveEditor(v);
      return null;
    }

    // ---- Tự uống đan trong trận ----
    const SKEY_PILL = 'mod:cheat_mod:uongdan';
    const pillCfg = { on: false, hp: true, hpPct: 40, mp: true, mpPct: 20, order: 'low', max: 3, skipInjury: true };
    try {
      const sv = JSON.parse(localStorage.getItem(SKEY_PILL) || 'null');
      if (isObj(sv)) for (const k of Object.keys(pillCfg)) if (k in sv && typeof sv[k] === typeof pillCfg[k]) pillCfg[k] = sv[k];
    } catch { /* dùng mặc định */ }
    const savePillCfg = () => { try { localStorage.setItem(SKEY_PILL, JSON.stringify(pillCfg)); } catch { /* bỏ qua */ } };
    const pillStat = { drunk: 0, last: '' };
    // Đan dùng được giữa trận để hồi `effect` ('khi_huyet' | 'linh_luc'), sắp theo phẩm thấp → cao rồi đảo nếu cần
    function pillCandidates(nv, effect) {
      const out = [];
      for (const [id, n] of Object.entries(nv?.tuiDo ?? {})) {
        if (!(n > 0)) continue;
        const it = tt.content.items.get(id);
        const t = it?.tran;
        if (!t || !(t[effect] > 0) || t.chieu || t.thuan || t.khong_che || t.bo_chay || t.bao_phat) continue;
        if (pillCfg.skipInjury && t.thuong_the > 0) continue;
        out.push({ id, n, pham: it.pham_cap ?? 0, ten: it.ten ?? id, amount: t[effect] });
      }
      out.sort((a, b) => a.pham - b.pham || a.amount - b.amount);
      if (pillCfg.order === 'high') out.reverse();
      return out;
    }
    let pillTurnKey = '';
    let pillTries = 0;
    function autoPillTick() {
      if (!pillCfg.on) return;
      const st = tt.state();
      const run = st?.run;
      const s = run?.tran;
      if (!s || s.luot !== 'ta' || !s.daGiaoChien || s.ketThuc || s.spectate || s.pvp || s.choKhach) return;
      const key = `${s.hiep}:${s.luot}`;
      if (key !== pillTurnKey) { pillTurnKey = key; pillTries = 0; }
      if (pillTries >= pillCfg.max) return;
      const ta = s.ta;
      if (!ta || !(ta.khiHuyetToiDa > 0)) return;
      const need = [];
      if (pillCfg.hp && ta.khiHuyet / ta.khiHuyetToiDa * 100 < pillCfg.hpPct) need.push('khi_huyet');
      if (pillCfg.mp && ta.linhLucToiDa > 0 && ta.linhLuc / ta.linhLucToiDa * 100 < pillCfg.mpPct) need.push('linh_luc');
      if (!need.length) return;
      const fn = tt.core['combat/combat']?.hanhDongTran;
      if (typeof fn !== 'function') { pillCfg.on = false; return fail('Không tự uống đan được', 'không tìm thấy combat.hanhDongTran'); }
      for (const eff of need) {
        const cand = pillCandidates(run.nhanVat, eff)[0];
        if (!cand) { if (pillStat.last !== `het:${eff}`) { pillStat.last = `het:${eff}`; tt.ui.toast(`Hết đan ${eff === 'khi_huyet' ? 'hồi khí huyết' : 'hồi linh lực'} để tự uống`); } continue; }
        pillTries++;
        let reason;
        try { runOrDirect((ctx) => { reason = fn(withContent(ctx), { loai: 'dan', item: cand.id }); }); } catch (e) { reason = e?.message ?? String(e); }
        if (reason) { pillTries = pillCfg.max; if (pillStat.last !== `loi:${reason}`) { pillStat.last = `loi:${reason}`; tt.ui.toast(`Không uống được ${cand.ten}: ${errText(reason)}`); } return; }
        pillStat.drunk++;
        pillStat.last = '';
        tt.ui.toast(`Tự uống ${cand.ten} (${eff === 'khi_huyet' ? 'khí huyết' : 'linh lực'} thấp)`);
        return; // mỗi nhịp một viên; nhịp sau xét lại chỉ số
      }
    }
    setInterval(() => { try { autoPillTick(); } catch (e) { mod.log('autoPill', e?.message ?? e); } }, 400);


    // ---- Đột phá: chắc chắn thành công (qua luật breakthroughChance, cần bật tùy chọn trong màn Mods) và phẩm chất luôn Hoàn Mỹ (sửa phamChat trong save) ----
    const DOT_KEY = 'mod:cheat_mod:dotpha';
    const dotCfg = (() => { try { return { chac: false, hoan: false, ...JSON.parse(localStorage.getItem(DOT_KEY) || '{}') }; } catch { return { chac: false, hoan: false }; } })();
    const saveDotCfg = () => { try { localStorage.setItem(DOT_KEY, JSON.stringify(dotCfg)); } catch { /* bỏ qua */ } };
    const dotRuleOn = mod.options?.dot_pha_chac === true;
    const REALM_TEN = { 2: 'Trúc Cơ', 3: 'Kết Đan', 4: 'Nguyên Anh', 5: 'Hóa Thần' };
    const realmTen = (cg) => REALM_TEN[cg] ?? `Cảnh ${cg}`;
    // Đặt phẩm chất Hoàn Mỹ cho cảnh giới `only` (hoặc mọi cảnh giới từ Trúc Cơ đến hiện tại). Trả số cảnh giới đã đổi.
    function setHoanMy(only) {
      let n = 0;
      runOrDirect((ctx) => {
        const nv = ctx.run?.nhanVat;
        if (!nv) return;
        nv.phamChat ??= {};
        const cur = nv.canhGioi ?? 0;
        for (let cg = 2; cg <= cur; cg++) {
          if (only != null && cg !== only) continue;
          if (nv.phamChat[cg] !== 'hoan_my') { nv.phamChat[cg] = 'hoan_my'; n++; }
        }
      });
      return n;
    }
    setInterval(() => {
      try {
        if (!dotCfg.hoan) return;
        const nv = tt.state().run?.nhanVat;
        if (!nv || (nv.canhGioi ?? 0) < 2) return;
        const g = nv.phamChat?.[nv.canhGioi];
        if (g && g !== 'hoan_my') { setHoanMy(nv.canhGioi); tt.ui.toast(`Phẩm chất ${realmTen(nv.canhGioi)} đã đặt thành Hoàn Mỹ`); }
      } catch (e) { mod.log('dotPha', e?.message ?? e); }
    }, 700);

    function buildDotUI(target) {
      const lab = (text, cb) => { const l = mk('label', 'display:flex;align-items:center;gap:6px;margin:6px 0;cursor:pointer'); const c = document.createElement('input'); c.type = 'checkbox'; cb(c); const sp = mk('span'); sp.textContent = text; l.append(c, sp); return l; };
      const note = mk('div', 'font-size:12px;opacity:.75;margin:4px 0');
      note.textContent = dotRuleOn
        ? 'Chắc chắn thành công: tỉ lệ đột phá đại cảnh giới luôn 100%. Vẫn bị chặn nếu chưa đủ điều kiện mở nút (tu vi chưa đầy…), và trận tâm ma (từ Nguyên Anh) vẫn phải thắng.'
        : 'Để dùng "chắc chắn thành công": vào Cài đặt → Mod → Cheat Mod, bật tùy chọn "Đột phá chắc chắn" rồi tải lại trang (bật xong game khóa Giao đấu như mọi mod đổi luật).';
      const cb1 = lab('Đột phá chắc chắn thành công (100%)', (c) => { c.checked = dotCfg.chac; c.disabled = !dotRuleOn; c.onchange = () => { dotCfg.chac = c.checked; saveDotCfg(); }; });
      const note2 = mk('div', 'font-size:12px;opacity:.75;margin:4px 0');
      note2.textContent = 'Phẩm chất Hoàn Mỹ: ngay khi đột phá xong, phẩm chất của cảnh giới đó được đặt thành Hoàn Mỹ (Hoàn Mỹ đạo cơ ở Trúc Cơ…). Chỉ sửa trong save, không cần tùy chọn.';
      const cb2 = lab('Luôn đột phá ra phẩm Hoàn Mỹ', (c) => { c.checked = dotCfg.hoan; c.onchange = () => { dotCfg.hoan = c.checked; saveDotCfg(); }; });
      const btn = mk('button', 'padding:6px 10px;margin-top:4px;cursor:pointer');
      btn.textContent = 'Đặt Hoàn Mỹ cho mọi cảnh giới đã qua (từ Trúc Cơ)';
      btn.onclick = () => {
        if (!hasRun()) { tt.ui.toast('Chưa vào kiếp'); return; }
        try { const n = setHoanMy(); tt.ui.toast(n ? `Đã đặt Hoàn Mỹ cho ${n} cảnh giới` : 'Các cảnh giới đã qua đều đã Hoàn Mỹ (hoặc chưa tới Trúc Cơ)'); } catch (e) { tt.ui.toast('Không đặt được: ' + (e?.message ?? e)); }
      };
      target.append(note, cb1, note2, cb2, btn);
    }

    function buildPillUI(target, kit) {
      const lab = (text, cb) => { const l = mk('label', 'display:flex;align-items:center;gap:6px;margin:6px 0;cursor:pointer'); const c = document.createElement('input'); c.type = 'checkbox'; cb(c); const sp = mk('span'); sp.textContent = text; l.append(c, sp); return l; };
      const numRow = (text, prop, min, max) => {
        const r = mk('div', 'display:flex;align-items:center;gap:6px;margin:4px 0');
        const t = mk('span', 'flex:1'); t.textContent = text;
        const i = mk('input', 'width:64px;padding:4px;text-align:center'); i.type = 'number'; i.min = String(min); i.max = String(max); i.value = String(pillCfg[prop]);
        i.onchange = () => { const n = Math.floor(Number(i.value)); pillCfg[prop] = Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : pillCfg[prop]; i.value = String(pillCfg[prop]); savePillCfg(); };
        r.append(t, i); return r;
      };
      const ord = mk('select', 'padding:4px;flex:1');
      ord.append(new Option('Đan phẩm thấp trước, lên dần phẩm cao', 'low'), new Option('Đan phẩm cao trước, xuống dần phẩm thấp', 'high'));
      ord.value = pillCfg.order;
      ord.onchange = () => { pillCfg.order = ord.value; savePillCfg(); };
      const ordRow = mk('div', 'display:flex;align-items:center;gap:6px;margin:6px 0');
      const ol = mk('span', 'opacity:.8'); ol.textContent = 'Thứ tự:'; ordRow.append(ol, ord);
      const stat = mk('div', 'font-size:12px;opacity:.75;margin-top:4px');
      const drawStat = () => { stat.textContent = `Đã tự uống ${pillStat.drunk} viên từ lúc mở game.`; };
      drawStat();
      const note = mk('div', 'font-size:12px;opacity:.7;margin-top:6px');
      note.textContent = 'Chỉ chạy trong trận đánh tay, đúng lượt của bạn, mỗi lần uống một viên rồi xét lại. Dùng đan trong túi có hiệu quả hồi khí huyết / linh lực (bỏ qua phù). Số viên tối đa mỗi lượt giới hạn để khỏi phí. Lựa chọn được nhớ lại.';
      target.append(
        lab('Bật tự uống đan', (c) => { c.checked = pillCfg.on; c.onchange = () => { pillCfg.on = c.checked; savePillCfg(); }; }),
        lab('Khi khí huyết thấp', (c) => { c.checked = pillCfg.hp; c.onchange = () => { pillCfg.hp = c.checked; savePillCfg(); }; }),
        numRow('Ngưỡng khí huyết dưới (%)', 'hpPct', 1, 99),
        lab('Khi linh lực thấp', (c) => { c.checked = pillCfg.mp; c.onchange = () => { pillCfg.mp = c.checked; savePillCfg(); }; }),
        numRow('Ngưỡng linh lực dưới (%)', 'mpPct', 1, 99),
        ordRow,
        numRow('Tối đa số viên mỗi lượt', 'max', 1, 10),
        lab('Bỏ qua đan có tác dụng phụ (thêm thương thế sau trận)', (c) => { c.checked = pillCfg.skipInjury; c.onchange = () => { pillCfg.skipInjury = c.checked; savePillCfg(); }; }),
        stat, note,
      );
      return drawStat;
    }

    function dumpInfo() {
      const out = {};
      const run = tt.state().run;
      out.nhanVatKeys = run ? Object.keys(run.nhanVat ?? {}) : null;
      out.runKeys = run ? Object.keys(run) : null;
      const st = run ? findIntentStore(run.nhanVat) : null;
      out.intent = { store: st ? Object.fromEntries(Object.entries(st).slice(0, 20)) : 'KHÔNG THẤY', active: activeIntentNow() };
      try { out.progressIntentFns = Object.keys(tt.core['progress/intent'] ?? {}); } catch { /* bỏ qua */ }
      try { out.effectFns = Object.keys(tt.core['kernel/effects'] ?? {}).filter((k) => /effect/i.test(k)); } catch { /* bỏ qua */ }
      out.familiarModules = Object.fromEntries(Object.keys(tt.core).filter((k) => /famil/i.test(k)).map((k) => [k, Object.keys(tt.core[k] ?? {})]));
      out.contentMaps = contentMaps().map(([k, v]) => `${k} (${v.size})`);
      const lists = run ? findFamLists(run) : [];
      out.famLists = lists.map((l) => ({ path: l.path.join('.'), n: famEntries(getAt(run, l.path)).length }));
      const first = lists[0] && famEntries(getAt(run, lists[0].path))[0];
      if (first) { try { out.famSample = JSON.parse(JSON.stringify(first[1])); } catch { out.famSample = 'không đọc được'; } }
      const tpl = famTemplates();
      out.templates = { n: tpl.length, sample: tpl.slice(0, 5) };
      const em = enemyMap();
      if (em) { const e = [...em.values()].find((x) => x.ngu_linh); if (e) out.enemyTemplateSample = JSON.parse(JSON.stringify(e)); }
      return JSON.stringify(out, null, 1);
    }

    // ---- Dựng giao diện ----
    function buildIntentUI(target, kit) {
      const info = mk('div', 'margin:4px 0 6px;font-size:12px;opacity:.8');
      const sel = mk('select', 'padding:4px;width:100%;margin:4px 0');
      const row = mk('div', 'display:flex;gap:6px;align-items:center;margin:6px 0');
      const num = mk('input', 'width:90px;padding:4px;text-align:center');
      num.type = 'number'; num.min = '0'; num.step = '1'; num.value = '100';
      num.onfocus = () => num.select();
      const read = () => { const n = Math.floor(Number(num.value)); if (!Number.isFinite(n) || n < 0) { tt.ui.toast('Số điểm phải từ 0 trở lên'); return null; } return n; };
      const cur = () => INTENTS.find(([k]) => k === sel.value);
      const draw = () => {
        const run = tt.state().run;
        const st = run ? findIntentStore(run.nhanVat) : null;
        const keep = sel.value;
        sel.replaceChildren();
        for (const [k, label] of INTENTS) sel.append(new Option(`${label} · ${st && k in st ? fmt(readPts(st[k])) : 0} điểm`, k));
        if (keep) sel.value = keep;
        const a = activeIntentNow();
        info.textContent = !run ? 'Chưa vào game' : `${a ? `Đang theo: ${INTENTS.find(([k]) => k === a.key)?.[1] ?? a.key} · ${fmt(a.points ?? 0)} điểm · bậc ${a.tier ?? '?'}` : 'Chưa có ý cảnh đang theo'}${st ? '' : ' · không dò thấy nơi lưu điểm (bấm Dò cấu trúc)'}`;
      };
      const quick = [100, 500, 1000, 5000].map((n) => kit.button({ text: `+${fmt(n)}`, kind: 'flat', size: 'sm', onClick: () => { const c = cur(); setIntent(c[0], c[1], n, 'add'); draw(); } }));
      row.append(num, kit.button({ text: 'Cộng', kind: 'primary', size: 'sm', onClick: () => { const n = read(); const c = cur(); if (n != null) { setIntent(c[0], c[1], n, 'add'); draw(); } } }), kit.button({ text: 'Đặt bằng', kind: 'flat', size: 'sm', onClick: () => { const n = read(); const c = cur(); if (n != null) { setIntent(c[0], c[1], n, 'set'); draw(); } } }));
      const qrow = mk('div', 'display:flex;gap:6px;flex-wrap:wrap;margin:4px 0');
      qrow.append(...quick);
      const note = mk('div', 'font-size:12px;opacity:.7;margin-top:6px');
      note.textContent = 'Cộng / đặt điểm cho từng ý cảnh. Bậc ý cảnh do game tự tính theo điểm (ví dụ ngưỡng bậc kế 700 điểm). Ý cảnh đang theo là ý cảnh nhiều điểm nhất.';
      target.append(info, sel, row, qrow, note);
      draw();
      return draw;
    }

    function buildFamUI(target, kit) {
      const top = mk('div', 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:4px 0');
      const listSel = mk('select', 'padding:4px;flex:1;min-width:0');
      const body = mk('div', 'display:flex;flex-direction:column;gap:6px;max-height:55vh;overflow:auto;margin:6px 0');
      const addBox = mk('div', 'border-top:1px solid #8884;margin-top:8px;padding-top:6px');
      const idBox = mk('div', 'border-top:1px solid #8884;margin-top:8px;padding-top:6px');
      const dump = mk('textarea', 'display:none;width:100%;height:140px;font:11px monospace;margin-top:6px');
      let lists = [];
      const curPath = () => lists.find((l) => l.path.join('.') === listSel.value)?.path;

      function entryCard(path, k, o) {
        const card = mk('div', 'border:1px solid #8886;border-radius:6px;padding:6px');
        const head = mk('div', 'display:flex;gap:6px;align-items:center;flex-wrap:wrap');
        const title = mk('div', 'flex:1 1 100%;min-width:0;font-weight:600;word-break:break-word');
        const subEl = mk('div', 'flex:1 1 100%;font-size:12px;opacity:.75;word-break:break-word');
        const setTitle = (obj) => { const inf = famInfo(obj, k); title.textContent = inf.title; subEl.textContent = inf.sub; };
        setTitle(o);
        const det = mk('div', 'display:none;margin-top:6px');
        const toggle = kit.button({ text: 'Sửa', kind: 'flat', size: 'sm', onClick: () => { det.style.display = det.style.display === 'none' ? '' : 'none'; if (det.childElementCount === 0) fill(); } });
        const clone = kit.button({ text: 'Nhân bản', kind: 'flat', size: 'sm', onClick: () => {
          if (famEdit(path, k, (cont) => {
            const copy = JSON.parse(JSON.stringify(cont[k]));
            for (const f of ['id', 'uid', 'key']) if (typeof copy[f] === 'string') copy[f] = `${copy[f]}_${Math.random().toString(36).slice(2, 6)}`;
            if (Array.isArray(cont)) cont.push(copy); else cont[`${k}_${Math.random().toString(36).slice(2, 6)}`] = copy;
          }, 'Đã nhân bản')) render();
        } });
        let armed = false;
        const del = kit.button({ text: 'Xóa', kind: 'ghost', size: 'sm', onClick: () => {
          if (!armed) { armed = true; tt.ui.toast('Bấm Xóa lần nữa để xác nhận'); setTimeout(() => { armed = false; }, 3000); return; }
          if (famEdit(path, k, (cont) => { if (Array.isArray(cont)) cont.splice(Number(k), 1); else delete cont[k]; }, 'Đã xóa')) render();
        } });
        head.append(title, subEl, toggle, clone, del);
        card.append(head, det);

        function fill() {
          const fresh = getAt(tt.state().run, path)?.[k] ?? o;
          const fields = [];
          for (const [f, v] of Object.entries(fresh)) {
            const r = mk('div', 'display:flex;gap:6px;align-items:flex-start;margin:3px 0');
            const lb = mk('div', 'width:30%;font-size:12px;opacity:.8;word-break:break-all;padding-top:5px');
            lb.textContent = f;
            let w = null;
            try { w = famWidget(f, v); } catch { w = null; }
            if (!w) {
              let inp;
              if (typeof v === 'boolean') { inp = mk('input'); inp.type = 'checkbox'; inp.checked = v; w = { el: inp, get: () => inp.checked }; }
              else if (typeof v === 'number') { inp = mk('input', 'flex:1;min-width:0;padding:4px'); inp.type = 'number'; inp.step = 'any'; inp.value = String(v); w = { el: inp, get: () => { const n = Number(inp.value); if (!Number.isFinite(n)) throw new Error(`"${f}" phải là số`); return n; } }; }
              else if (typeof v === 'string') { inp = mk('input', 'flex:1;min-width:0;padding:4px'); inp.value = v; w = { el: inp, get: () => inp.value }; }
              else { inp = mk('textarea', 'flex:1;min-width:0;padding:4px;font:11px monospace;height:60px'); inp.value = JSON.stringify(v); w = { el: inp, get: () => { try { return JSON.parse(inp.value); } catch { throw new Error(`"${f}" không phải JSON hợp lệ`); } } }; }
            }
            fields.push([f, v, w]);
            r.append(lb, w.el);
            det.append(r);
          }
          det.append(kit.button({ text: 'Lưu thay đổi', kind: 'primary', block: true, onClick: () => {
            const patch = {};
            for (const [f, v, w] of fields) {
              let nv;
              try { nv = w.get(); } catch (e) { return tt.ui.toast(e.message); }
              if (JSON.stringify(nv) !== JSON.stringify(v)) patch[f] = nv;
            }
            if (!Object.keys(patch).length) return tt.ui.toast('Không có thay đổi');
            if (famEdit(path, k, (cont) => Object.assign(cont[k], patch), `Đã lưu ${Object.keys(patch).length} trường`)) { setTitle(getAt(tt.state().run, path)?.[k] ?? o); }
          } }));
        }
        return card;
      }

      function render() {
        const run = tt.state().run;
        body.replaceChildren();
        if (!run) { body.textContent = 'Chưa vào game'; return; }
        lists = findFamLists(run);
        const keep = listSel.value;
        listSel.replaceChildren();
        for (const l of lists) listSel.append(new Option(`${l.path.join('.')} (${famEntries(getAt(run, l.path)).length})`, l.path.join('.')));
        if (keep && lists.some((l) => l.path.join('.') === keep)) listSel.value = keep;
        const path = curPath();
        if (!path) { body.textContent = 'Không dò thấy danh sách ngự linh. Bấm "Dò cấu trúc" và gửi báo cáo để chỉnh mod.'; return; }
        const ents = famEntries(getAt(run, path));
        if (!ents.length) body.textContent = 'Danh sách trống.';
        const groups = new Map();
        for (const [k, o] of ents) { const g = famInfo(o, k).kind; if (!groups.has(g)) groups.set(g, []); groups.get(g).push([k, o]); }
        for (const [g, arr] of groups) {
          const h = mk('div', 'font-weight:700;margin:8px 0 2px;padding-bottom:2px;border-bottom:1px solid #8886');
          h.textContent = `${kindName(g)} (${arr.length})`;
          body.append(h);
          for (const [k, o] of arr) body.append(entryCard(path, k, o));
        }
      }

      // Thêm từ mẫu
      const tpl = mk('select', 'padding:4px;flex:1;min-width:0');
      const kindSel = mk('select', 'padding:4px');
      const drawTpl = () => {
        const all = famTemplates();
        const kinds = [...new Set(all.map((t) => t.kind))];
        const kk = kindSel.value;
        kindSel.replaceChildren(new Option('Mọi loại', ''));
        for (const k of kinds) kindSel.append(new Option(kindName(k), k));
        if (kk) kindSel.value = kk;
        tpl.replaceChildren();
        for (const t of all.filter((x) => !kindSel.value || x.kind === kindSel.value)) tpl.append(new Option(`${t.ten} (${kindName(t.kind)})`, t.id));
      };
      kindSel.onchange = drawTpl;
      const addRow = mk('div', 'display:flex;gap:6px;flex-wrap:wrap;margin:4px 0');
      addRow.append(kindSel, tpl);
      addBox.append(mk('div', 'font-weight:600;margin-bottom:4px'), addRow);
      addBox.firstChild.textContent = 'Thêm ngự linh từ mẫu / đổi loại';
      addBox.append(kit.button({ text: 'Thêm (sao chép con đầu rồi đổi sang mẫu này)', kind: 'flat', block: true, onClick: () => {
        const path = curPath();
        const id = tpl.value;
        if (!path || !id) return tt.ui.toast('Chưa chọn danh sách hoặc mẫu');
        const ents = famEntries(getAt(tt.state().run, path));
        if (!ents.length) return tt.ui.toast('Cần có sẵn ít nhất 1 ngự linh trong danh sách để làm khuôn');
        const em = enemyMap();
        const sample = ents[0][1];
        const tf = Object.keys(sample).find((f) => typeof sample[f] === 'string' && em && (em.has(sample[f]) || em.has(`enemy.${sample[f]}`)));
        if (!tf) return tt.ui.toast('Không nhận ra trường "loại / mẫu" của ngự linh (bấm Dò cấu trúc, gửi báo cáo)');
        const t = famTemplates().find((x) => x.id === id);
        const val = em.has(sample[tf]) ? id : id.replace(/^enemy\./, '');
        if (famEdit(path, 0, (cont) => {
          const copy = JSON.parse(JSON.stringify(Array.isArray(cont) ? cont[0] : Object.values(cont)[0]));
          copy[tf] = val;
          for (const f of NAME_F) if (typeof copy[f] === 'string' && t) copy[f] = t.ten;
          for (const f of ['id', 'uid', 'key']) if (f !== tf && typeof copy[f] === 'string') copy[f] = `${copy[f]}_${Math.random().toString(36).slice(2, 6)}`;
          if (Array.isArray(cont)) cont.push(copy); else cont[`new_${Math.random().toString(36).slice(2, 6)}`] = copy;
        }, `Đã thêm ${t?.ten ?? id}`)) render();
      } }));
      const addNote = mk('div', 'font-size:12px;opacity:.7;margin-top:4px');
      addNote.textContent = 'Để đổi loại / huyết mạch / dòng / đặc tính của con có sẵn: bấm Sửa rồi đổi trường tương ứng (dùng "Tra id" bên dưới để lấy id đúng).';
      addBox.append(addNote);

      // Tra id nội dung
      const idq = mk('input', 'width:100%;padding:4px;box-sizing:border-box');
      idq.type = 'search'; idq.placeholder = 'Tra id nội dung (tên hoặc id), bấm để sao chép…';
      const idl = mk('div', 'display:flex;flex-direction:column;gap:2px;max-height:30vh;overflow:auto;margin-top:4px;font-size:12px');
      idq.oninput = () => {
        const kw = norm(idq.value.trim());
        idl.replaceChildren();
        if (kw.length < 2) return;
        let n = 0;
        for (const [, m] of contentMaps()) {
          for (const [id, d] of m) {
            if (typeof id !== 'string' || id.startsWith('item.')) continue;
            const ten = d?.ten ?? '';
            if (norm(id).includes(kw) || norm(ten).includes(kw)) {
              const b = mk('div', 'cursor:pointer;padding:2px 4px;border-radius:4px;background:#8882');
              b.textContent = `${ten} — ${id}`;
              b.onclick = () => tt.ui.toast(copyText(id) ? `Đã sao chép ${id}` : id);
              idl.append(b);
              if (++n >= 40) return;
            }
          }
        }
      };
      idBox.append(idq, idl);

      const dumpBtn = kit.button({ text: 'Dò cấu trúc', kind: 'ghost', size: 'sm', onClick: () => {
        try { dump.value = dumpInfo(); } catch (e) { dump.value = `Lỗi: ${e?.message ?? e}`; }
        dump.style.display = '';
        dump.select();
        tt.ui.toast(copyText(dump.value) ? 'Đã sao chép báo cáo, dán gửi cho Claude' : 'Chọn toàn bộ và sao chép báo cáo');
      } });
      top.append(listSel, kit.button({ text: 'Làm mới', kind: 'flat', size: 'sm', onClick: () => { render(); drawTpl(); } }), dumpBtn);
      listSel.onchange = render;
      target.append(top, body, addBox, idBox, dump);
      render();
      drawTpl();
      return render;
    }

    function mountPanel(el) {
      panelOpen = true;
      panelOpenedAt = Date.now();
      panelEl = el;
      const kit = tt.ui.kit;
      const css = (node, s) => ((node.style.cssText = s), node);
      const box = (tag, s) => css(document.createElement(tag), s);

      // Hai nhóm ẩn, bấm nút mới mở ra
      const stoneBox = box('div', 'display:none');
      const itemBox = box('div', 'display:none');
      const statBox = box('div', 'display:none');
      const cultBox = box('div', 'display:none');
      const loveBox = box('div', 'display:none');
      const bagBox = box('div', 'display:none');
      const sortBox = box('div', 'display:none');
      const xpBox = box('div', 'display:none');
      const intentBox = box('div', 'display:none');
      const famBox = box('div', 'display:none');
      const pillBox = box('div', 'display:none');
      function toggleBtn(text, target) {
        const wrap = box('div', 'margin:4px 0');
        const draw = () => {
          wrap.replaceChildren(kit.button({ text: `${target.style.display === 'none' ? '▸' : '▾'} ${text}`, kind: 'flat', block: true, onClick: () => {
            target.style.display = target.style.display === 'none' ? '' : 'none';
            draw();
          } }));
        };
        draw();
        return wrap;
      }
      el.append(toggleBtn('Linh thạch', stoneBox), stoneBox);
      el.append(toggleBtn('Give item', itemBox), itemBox);
      el.append(toggleBtn('Kinh nghiệm nghề', xpBox), xpBox);
      el.append(toggleBtn('Tu vi', cultBox), cultBox);
      el.append(toggleBtn('Chỉ số', statBox), statBox);
      el.append(toggleBtn('Đạo lữ', loveBox), loveBox);
      el.append(toggleBtn('Túi đồ', bagBox), bagBox);
      el.append(toggleBtn('Sắp xếp đồ', sortBox), sortBox);
      el.append(toggleBtn('Ý cảnh', intentBox), intentBox);
      el.append(toggleBtn('Ngự linh (linh thú, khôi lỗi, cổ, thi…)', famBox), famBox);
      const redrawIntent = buildIntentUI(intentBox, kit);
      buildFamUI(famBox, kit);
      el.append(toggleBtn('Tự uống đan trong trận', pillBox), pillBox);
      const redrawPill = buildPillUI(pillBox, kit);
      const dotBox = box('div', 'display:none');
      el.append(toggleBtn('Đột phá chắc chắn / Hoàn Mỹ', dotBox), dotBox);
      buildDotUI(dotBox);

      // Linh thạch
      const cur = box('div', 'margin:4px 0 8px;opacity:.85');
      const drawCur = () => (cur.textContent = `Hiện có: ${fmt(tt.state().run?.nhanVat.linhThach ?? 0)} linh thạch`);
      drawCur();
      stoneBox.append(cur);
      stoneBox.append(kit.actionBar({ buttons: STONES.map((n, i) => ({
        text: `+${n / 1000}k`, kind: i === 0 ? 'primary' : 'flat', onClick: () => giveStones(n),
      })) }));

      // Vật phẩm
      const bar = box('div', 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0');
      const q = box('input', 'flex:1 1 140px;min-width:0;padding:4px 8px');
      q.type = 'search';
      q.placeholder = 'Tìm theo tên hoặc id…';
      const sel = box('select', 'padding:4px');
      for (const [v, label] of Object.entries(TYPE_NAMES)) sel.append(new Option(label, v));
      const phamSel = box('select', 'padding:4px');
      phamSel.append(new Option('Mọi phẩm', ''));
      for (let p = 1; p <= 8; p++) phamSel.append(new Option(p === 8 ? 'Phẩm 8 (Nghịch Thiên)' : `Phẩm ${p}`, String(p)));
      phamSel.append(new Option('Không có phẩm', '0'));
      bar.append(q, sel, phamSel);
      itemBox.append(bar);
      const info = box('div', 'font-size:12px;opacity:.7;margin:2px 0 6px');
      const list = box('div', 'display:flex;flex-direction:column;gap:4px;max-height:50vh;overflow:auto');
      itemBox.append(info, list);

      const qtyOf = new Map(); // nhớ số lượng đã chỉnh cho từng vật khi lọc lại
      function render() {
        const kw = norm(q.value.trim());
        const type = sel.value;
        const inType = (it) => !type || (SPECIAL[type] ? SPECIAL[type](it) : it.loai === type);
        const phamV = phamSel.value;
        const found = items().filter((it) => inType(it) && (phamV === '' || it.pham === Number(phamV)) && (!kw || it.key.includes(kw)));
        info.textContent = found.length > MAX_ROWS ? `${found.length} vật, hiện ${MAX_ROWS} đầu: gõ thêm để lọc` : `${found.length} vật`;
        list.replaceChildren();
        for (const it of found.slice(0, MAX_ROWS)) {
          const row = box('div', 'display:flex;align-items:center;gap:6px');
          let icon = null;
          try { icon = kit.itemIcon(it.id); } catch { /* không có icon thì bỏ */ }
          if (icon) row.append(icon);
          const name = box('div', 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap');
          name.textContent = it.ten;
          name.classList.add(`pham-${it.pham}`);
          const pc = phamColor(it.pham);
          if (pc) name.style.color = pc;
          name.title = `${it.id}${it.pham ? ` · phẩm ${it.pham}` : ''}`;
          const qty = box('input', 'width:64px;padding:4px;text-align:center');
          qty.type = 'number';
          qty.min = '1';
          qty.step = '1';
          qty.value = String(qtyOf.get(it.id) ?? 1); // mặc định 1, bấm vào để đổi
          qty.title = 'Số lượng';
          qty.onfocus = () => qty.select();
          qty.oninput = () => qtyOf.set(it.id, qty.value);
          const go = () => {
            const n = Math.floor(Number(qty.value));
            if (!Number.isFinite(n) || n < 1) { qty.value = '1'; return tt.ui.toast('Số lượng phải từ 1 trở lên'); }
            giveItem(it.id, it.ten, n);
          };
          qty.onkeydown = (e) => { if (e.key === 'Enter') go(); };
          row.append(name, qty, kit.button({ text: 'Give', kind: 'flat', size: 'sm', onClick: go }));
          list.append(row);
        }
      }
      q.oninput = render;
      sel.onchange = render;
      phamSel.onchange = render;
      render();


      // Kinh nghiệm nghề: luyện đan / luyện phù / luyện bảo / trận pháp (mặc định 50, sửa được)
      xpBox.append(kit.section({ title: 'Cộng kinh nghiệm nghề' }));
      const xpRow = box('div', 'display:flex;align-items:center;gap:6px;margin:6px 0');
      const xpIn = box('input', 'width:90px;padding:4px;text-align:center');
      xpIn.type = 'number';
      xpIn.min = '1';
      xpIn.step = '1';
      xpIn.value = '50'; // mặc định 50, bấm vào để đổi
      xpIn.onfocus = () => xpIn.select();
      const lbl = box('span', 'opacity:.8');
      lbl.textContent = 'Kinh nghiệm mỗi lần bấm:';
      xpRow.append(lbl, xpIn);
      xpBox.append(xpRow);
      const readXp = () => {
        const n = Math.floor(Number(xpIn.value));
        if (!Number.isFinite(n) || n < 1) { xpIn.value = '50'; tt.ui.toast('Kinh nghiệm phải từ 1 trở lên'); return 0; }
        return n;
      };
      xpBox.append(kit.actionBar({ buttons: CRAFTS.map(([id, label]) => ({
        text: label, kind: 'flat', onClick: () => { const n = readXp(); if (n) giveCraftExp(id, label, n); },
      })) }));
      const xpNote = box('div', 'font-size:12px;opacity:.7;margin-top:4px');
      xpNote.textContent = 'Kinh nghiệm bị kẹp ở ngưỡng khảo hạch của bậc hiện tại; chưa vào nghề thì tự vào nghề (bậc Đồ).';
      xpBox.append(xpNote);

      // Tu vi: cộng vào tu vi hiện tại (mặc định 10, sửa được)
      const cuCur = box('div', 'margin:4px 0 6px;opacity:.85');
      const cuRow = box('div', 'display:flex;align-items:center;gap:6px;margin:6px 0');
      const cuIn = box('input', 'width:100px;padding:4px;text-align:center');
      cuIn.type = 'number';
      cuIn.min = '1';
      cuIn.step = '1';
      cuIn.value = '10';
      cuIn.onfocus = () => cuIn.select();
      const cuLbl = box('span', 'opacity:.8');
      cuLbl.textContent = 'Tu vi cộng thêm:';
      cuRow.append(cuLbl, cuIn);
      const cuGo = () => {
        const n = Math.floor(Number(cuIn.value));
        if (!Number.isFinite(n) || n < 1) { cuIn.value = '10'; return tt.ui.toast('Nhập số từ 1 trở lên'); }
        giveCultivation(n);
      };
      cuIn.onkeydown = (e) => { if (e.key === 'Enter') cuGo(); };
      const cuNote = box('div', 'font-size:12px;opacity:.7;margin-top:6px');
      cuNote.textContent = 'Cộng vào tu vi hiện tại, không đổi mức cần của tiểu cảnh giới. Phần vượt mức đầy sẽ vào bình cảnh theo luật game.';
      cultBox.append(cuCur, cuRow, kit.button({ text: 'Cộng tu vi', kind: 'flat', block: true, onClick: cuGo }), cuNote);
      const drawCult = () => { cuCur.textContent = `Hiện tại: ${cultText()}`; };
      drawCult();

      // Túi đồ: thêm ô (mặc định 10, sửa được)
      const bgCur = box('div', 'margin:4px 0 6px;opacity:.85');
      const bgRow = box('div', 'display:flex;align-items:center;gap:6px;margin:6px 0');
      const bgIn = box('input', 'width:100px;padding:4px;text-align:center');
      bgIn.type = 'number';
      bgIn.step = '1';
      bgIn.value = '10';
      bgIn.onfocus = () => bgIn.select();
      const bgLbl = box('span', 'opacity:.8');
      bgLbl.textContent = 'Số ô thêm:';
      bgRow.append(bgLbl, bgIn);
      const bgGo = () => {
        const n = Math.trunc(Number(bgIn.value));
        if (!Number.isFinite(n) || n === 0) { bgIn.value = '10'; return tt.ui.toast('Nhập số khác 0'); }
        addBagSlots(n);
      };
      bgIn.onkeydown = (e) => { if (e.key === 'Enter') bgGo(); };
      const bgNote = box('div', 'font-size:12px;opacity:.7;margin-top:6px');
      bgNote.textContent = 'Mod tự nâng túi lên số ô mặc định (tùy chọn trong màn Mods, 200) khi vào kiếp. Nhập số âm để bớt ô.';
      bagBox.append(bgCur, bgRow, kit.button({ text: 'Thêm ô túi', kind: 'flat', block: true, onClick: bgGo }), bgNote);
      const drawBag = () => { const c = bagCap(); bgCur.textContent = `Sức chứa hiện tại: ${c == null ? '-' : fmt(c)} ô`; };
      drawBag();

      // Sắp xếp hành trang + kho động phủ
      const soRow = box('div', 'display:flex;align-items:center;gap:6px;margin:6px 0');
      const soLbl = box('span', 'opacity:.8');
      soLbl.textContent = 'Kiểu sắp xếp:';
      const soSel = box('select', 'padding:4px;flex:1');
      for (const [k, label] of SORTS) { const o = document.createElement('option'); o.value = k; o.textContent = label; soSel.append(o); }
      soSel.value = sortCfg.key;
      soSel.onchange = () => { sortCfg.key = soSel.value; saveSortCfg(); };
      soRow.append(soLbl, soSel);
      const checkRow = (text, prop, tip) => {
        const lab = box('label', 'display:flex;align-items:center;gap:6px;margin:6px 0;cursor:pointer');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = !!sortCfg[prop];
        cb.onchange = () => { sortCfg[prop] = cb.checked; saveSortCfg(); };
        const sp = box('span', '');
        sp.textContent = text;
        if (tip) lab.title = tip;
        lab.append(cb, sp);
        return lab;
      };
      const soNote = box('div', 'font-size:12px;opacity:.7;margin-top:6px');
      soNote.textContent = 'Dùng đúng cách sắp xếp của game, không thêm bớt đồ. Khi bật tự động, hành trang được sắp xếp mỗi lần bạn mở bảng Nhân vật. Lựa chọn được nhớ lại sau khi thoát game.';
      sortBox.append(
        soRow,
        checkRow('Tự động sắp xếp hành trang', 'bag'),
        kit.button({ text: 'Sắp xếp hành trang ngay', kind: 'flat', block: true, onClick: () => sortBag(false) }),
        soNote,
      );

      // Đạo lữ: tìm NPC theo tên, hiện hảo cảm, cộng 1 / 5 / 10
      const lvBar = box('div', 'margin:6px 0');
      const lvQ = box('input', 'width:100%;box-sizing:border-box;padding:4px 8px');
      lvQ.type = 'search';
      lvQ.placeholder = 'Tìm NPC theo tên…';
      lvBar.append(lvQ);
      const lvInfo = box('div', 'font-size:12px;opacity:.7;margin:2px 0 6px');
      const lvList = box('div', 'display:flex;flex-direction:column;gap:6px;max-height:50vh;overflow:auto');
      loveBox.append(lvBar, lvInfo, lvList);
      function drawLove() {
        const found = findNpcs(lvQ.value.trim());
        lvInfo.textContent = tt.state().run ? `${found.length} người${found.length >= 30 ? ' (hiện 30 đầu, gõ thêm để lọc)' : ''}` : 'Chưa vào game';
        lvList.replaceChildren();
        for (const n of found) {
          const row = box('div', 'display:flex;align-items:center;gap:6px;flex-wrap:wrap');
          const info = box('div', 'flex:1 1 150px;min-width:0');
          const h = npcAffinity(n.id);
          const nameEl = box('div', 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap');
          nameEl.textContent = n.name;
          nameEl.title = n.id;
          const sub = box('div', 'font-size:12px;opacity:.75');
          sub.textContent = `${n.bond} · ${npcRealmName(n)} · hảo cảm ${h ?? '?'}${h != null && affinityLabel(h) ? ` (${affinityLabel(h)})` : ''}`;
          info.append(nameEl, sub);
          row.append(info);
          for (const d of [1, 5, 10]) row.append(kit.button({ text: `+${d}`, kind: 'flat', size: 'sm', onClick: () => giveAffinity(n.id, n.name, d) }));
          row.append(kit.button({ text: 'Đi tới', kind: 'primary', size: 'sm', tip: 'Dịch chuyển tới chỗ NPC đang ở', onClick: () => goToNpc(n.id, n.name) }));
          lvList.append(row);
        }
      }
      lvQ.oninput = drawLove;
      drawLove();

      // Chỉ số: cộng thẳng vào giá trị gốc (mặc định 10, sửa được; số âm để trừ)
      const stRow = box('div', 'display:flex;align-items:center;gap:6px;margin:6px 0');
      const stIn = box('input', 'width:90px;padding:4px;text-align:center');
      stIn.type = 'number';
      stIn.step = '1';
      stIn.value = '10';
      stIn.onfocus = () => stIn.select();
      const stLbl = box('span', 'opacity:.8');
      stLbl.textContent = 'Cộng mỗi lần bấm:';
      stRow.append(stLbl, stIn);
      statBox.append(stRow);
      const stBtns = STATS.map(([k, label]) => {
        const b = () => kit.button({ text: `${label}`, kind: 'flat', block: true, onClick: () => {
          const n = Math.trunc(Number(stIn.value));
          if (!Number.isFinite(n) || n === 0) { stIn.value = '10'; return tt.ui.toast('Nhập số khác 0'); }
          giveStat(k, label, n);
        } });
        return [k, label, b()];
      });
      const stGrid = box('div', 'display:flex;flex-direction:column;gap:4px');
      const stVals = {};
      for (const [k, label, btn] of stBtns) {
        const line = box('div', 'display:flex;align-items:center;gap:8px');
        const v = box('span', 'min-width:56px;text-align:right;opacity:.85');
        stVals[k] = v;
        btn.style.flex = '1';
        line.append(btn, v);
        stGrid.append(line);
      }
      statBox.append(stGrid);
      const drawStats = () => { for (const [k] of STATS) stVals[k].textContent = fmt(statNow(k) ?? 0); };
      drawStats();

      // Ẩn nút
      el.append(kit.section({ title: 'Nút nổi' }));
      el.append(kit.button({ text: 'Xóa dấu "đã chỉnh tay" của kiếp này', kind: 'ghost', size: 'sm', onClick: clearHandEdited }));
      const vis = box('div', 'display:flex;gap:6px;flex-wrap:wrap;margin:4px 0');
      vis.append(
        kit.button({ text: 'Ẩn nút Cheat Mod', kind: 'ghost', size: 'sm', onClick: () => { setVisible(false); tt.ui.toast('Đã ẩn nút CM. Bấm "Hiện" để hiện lại'); } }),
        kit.button({ text: 'Hiện', kind: 'ghost', size: 'sm', onClick: () => { setVisible(true); tt.ui.toast('Đã hiện nút CM'); } }),
      );
      el.append(vis);
      const note = box('div', 'font-size:12px;opacity:.7;margin-top:4px');
      note.textContent = 'Bấm lại nút CM hoặc bấm ra ngoài bảng để đóng. Ẩn / Hiện được nhớ lại sau khi thoát game. Trên máy tính: Alt+C.';
      el.append(note);

      const stopSub = tt.subscribe(() => { drawCur(); drawStats(); drawCult(); drawBag(); if (intentBox.style.display !== 'none') redrawIntent(); if (pillBox.style.display !== 'none') redrawPill(); if (loveBox.style.display !== 'none') drawLove(); });
      return () => {
        panelOpen = false;
        panelEl = null;
        try { stopSub?.(); } catch { /* bỏ qua */ }
      };
    }
    mod.ui.addPanel({ id: 'cheat', title: 'Cheat Mod', fab: false, mount: mountPanel });

    // ---- Nút nổi riêng, kéo được ----
    const fab = document.createElement('button');
    fab.textContent = 'CM';
    fab.title = 'Cheat Mod';
    fab.setAttribute('aria-label', 'Cheat Mod');
    fab.style.cssText = 'position:fixed;left:10px;bottom:96px;z-index:9000;width:38px;height:38px;padding:0;border-radius:50%;border:1px solid #c9a24b;background:#2a1d12;color:#f2d98a;font:700 12px/1 system-ui,sans-serif;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 2px 8px #0008;touch-action:none;opacity:.85;-webkit-tap-highlight-color:transparent';
    let drag = null;
    fab.addEventListener('pointerdown', (e) => {
      const r = fab.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, moved: false };
      fab.setPointerCapture(e.pointerId);
    });
    fab.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 5) drag.moved = true;
      if (!drag.moved) return;
      fab.style.left = Math.max(0, Math.min(innerWidth - fab.offsetWidth, e.clientX - drag.dx)) + 'px';
      fab.style.top = Math.max(0, Math.min(innerHeight - fab.offsetHeight, e.clientY - drag.dy)) + 'px';
      fab.style.bottom = 'auto';
    });
    fab.addEventListener('pointerup', () => {
      const moved = drag?.moved;
      drag = null;
      if (!moved) { if (panelOpen) closePanel(); else mod.ui.openPanel('cheat'); }
    });
    document.body.append(fab);

    // Ẩn/hiện được nhớ lại sau khi thoát game: chỉ đổi khi bạn bấm Hiện/Ẩn (hoặc Alt+C),
    // trừ khi bạn vừa đổi tùy chọn "Hiện nút Cheat Mod" trong màn Mods (lúc đó tùy chọn được ưu tiên).
    const optNut = mod.options.nut !== false;
    const SKEY = 'mod:cheat_mod:nut';
    let visible = optNut;
    try {
      const saved = JSON.parse(localStorage.getItem(SKEY) || 'null');
      if (saved && saved.opt === optNut && typeof saved.v === 'boolean') visible = saved.v;
    } catch { /* không đọc được thì dùng tùy chọn */ }
    function setVisible(v) {
      visible = v;
      fab.style.display = v ? 'flex' : 'none';
      try { localStorage.setItem(SKEY, JSON.stringify({ v, opt: optNut })); } catch { /* bỏ qua */ }
    }
    setVisible(visible);
    const onKey = (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'c') { e.preventDefault(); setVisible(!visible); }
    };
    window.addEventListener('keydown', onKey);
    mod.log('Cheat Mod sẵn sàng, nút', visible ? 'hiện' : 'ẩn');
  },
});
