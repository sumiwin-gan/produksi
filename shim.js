/* Penghubung ke Google Sheets (Apps Script). Mengganti penyimpanan lokal agar data otomatis sinkron. */
(function () {
  const API = window.API_URL;
  const ADMIN_PAGE = window.IS_ADMIN_PAGE === true;
  let rows = [], cfg, cs = [], ds = [], started = false, pin = '';
  try { pin = localStorage.getItem('pin') || ''; } catch (e) {}
  const post = b => fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(b) }).then(r => r.json());
  const snap = () => ({ docs: rows.map(d => ({ id: d.id, data: () => { const { id, ...x } = d; return x; } })) });
  const cfgSnap = () => ({ data: () => cfg });
  const fire = () => { cs.forEach(f => f(snap())); ds.forEach(f => f(cfgSnap())); };
  let pending = 0, wseq = 0; // penyimpanan yang sedang berjalan & penanda urutan
  async function pull() {
    if (pending > 0) return; // jangan ambil data saat ada simpan berjalan (cegah data lama menimpa)
    const my = wseq;
    try {
      const r = await fetch(API).then(r => r.json());
      if (pending > 0 || my !== wseq) return; // hasil ini basi: ada perubahan sejak diminta
      rows = r.rows || [];
      cfg = r.config && Object.keys(r.config).length ? r.config : undefined;
      fire();
    } catch (e) {}
  }
  function start() {
    if (started) return; started = true; pull();
    setInterval(() => { if (!document.hidden) pull(); }, 5000);
  }
  async function write(b) {
    pending++; wseq++;
    let r;
    try { r = await post(Object.assign({ pin }, b)); }
    catch (e) { r = { ok: false, error: 'Koneksi gagal' }; }
    finally { pending--; wseq++; }
    pull(); // sinkron ulang setelah simpan (berhasil atau gagal)
    if (!r.ok) throw new Error(r.error || 'Gagal menyimpan');
  }
  const local = fn => { fn(); fire(); };
  const DB = {
    collection: () => ({
      doc: id => ({
        set: async d => { local(() => { rows = rows.filter(x => x.id !== id).concat({ id, ...d }); }); await write({ action: 'set', id, data: d }); },
        update: async d => { local(() => { rows = rows.map(x => x.id === id ? { ...x, ...d } : x); }); await write({ action: 'update', id, data: d }); },
        delete: async () => { local(() => { rows = rows.filter(x => x.id !== id); }); await write({ action: 'delete', id }); }
      }),
      onSnapshot: fn => { cs.push(fn); start(); fn(snap()); return () => {}; }
    }),
    doc: () => ({
      set: async d => { cfg = d; fire(); await write({ action: 'config', data: d }); },
      onSnapshot: fn => { ds.push(fn); start(); fn(cfgSnap()); return () => {}; }
    })
  };
  async function ensureAdmin() {
    if (!ADMIN_PAGE) return false;
    for (let i = 0; i < 3; i++) {
      if (!pin) { pin = prompt('Masukkan PIN admin:') || ''; if (!pin) return false; }
      try { const r = await post({ action: 'check', pin }); if (r.ok) { try { localStorage.setItem('pin', pin); } catch (e) {} return true; } } catch (e) { return false; }
      pin = ''; try { localStorage.removeItem('pin'); } catch (e) {}
      alert('PIN salah.');
    }
    return false;
  }
  window.claude = {
    use: async n => n === 'user' ? { canEdit: async () => ensureAdmin(), isOwner: async () => false }
      : n === 'db' ? DB
      : n === 'downloads' ? { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); } }
      : null
  };
})();
