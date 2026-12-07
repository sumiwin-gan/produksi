/* Penghubung Google Sheets (Apps Script)
   Charging Material - Bug Fix V1.2
*/
(function () {
  const API = window.API_URL;
  const ADMIN_PAGE = window.IS_ADMIN_PAGE === true;

  let rows = [];
  let cfg;
  let cs = [];
  let ds = [];
  let started = false;
  let pin = '';
  let pending = 0;
  let wseq = 0;
  let pulling = false;

  try {
    pin = localStorage.getItem('pin') || '';
  } catch (e) {}

  const post = b => fetch(API, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain'
    },
    body: JSON.stringify(b)
  }).then(r => r.json());

  const snap = () => ({
    docs: rows.map(d => ({
      id: d.id,
      data: () => {
        const { id, ...x } = d;
        return x;
      }
    }))
  });

  const cfgSnap = () => ({
    data: () => cfg
  });

  const same = (a, b) =>
    JSON.stringify(a) === JSON.stringify(b);

  function fireRows() {
    cs.forEach(f => {
      try {
        f(snap());
      } catch (e) {
        console.error(e);
      }
    });
  }

  function fireConfig() {
    ds.forEach(f => {
      try {
        f(cfgSnap());
      } catch (e) {
        console.error(e);
      }
    });
  }

  async function pull() {
    if (pending > 0 || pulling) return;

    pulling = true;
    const my = wseq;

    try {
      const r = await fetch(API, {
        cache: 'no-store'
      }).then(r => r.json());

      if (pending > 0 || my !== wseq) return;

      if (!Array.isArray(r.rows)) {
        throw new Error('Data server tidak valid');
      }

      const nextRows = r.rows;

      const nextCfg =
        r.config && Object.keys(r.config).length
          ? r.config
          : undefined;

      const rowsChanged = !same(rows, nextRows);
      const cfgChanged = !same(cfg, nextCfg);

      rows = nextRows;
      cfg = nextCfg;

      // Refresh hanya jika data berubah.
      if (rowsChanged) fireRows();
      if (cfgChanged) fireConfig();

    } catch (e) {
      console.error('Sinkronisasi gagal:', e);
    } finally {
      pulling = false;
    }
  }

  function start() {
    if (started) return;

    started = true;
    pull();

    setInterval(() => {
      if (!document.hidden && pending === 0) {
        pull();
      }
    }, 5000);
  }

  async function write(b, applyLocal) {
    pending++;
    wseq++;

    let r;

    try {
      r = await post(Object.assign({ pin }, b));

      if (!r || !r.ok) {
        throw new Error(
          r?.error || 'Gagal menyimpan'
        );
      }

      // Update lokal setelah server berhasil menyimpan.
      if (applyLocal) applyLocal();

    } catch (e) {
      console.error('Penyimpanan gagal:', e);
      throw e;

    } finally {
      pending--;
      wseq++;

      if (pending === 0) {
        pull();
      }
    }
  }

  // Antrean penyimpanan untuk mencegah benturan.
  let queue = Promise.resolve();

  function enqueue(fn) {
    const task = queue.then(fn);
    queue = task.catch(() => {});
    return task;
  }

  const DB = {
    collection: () => ({
      doc: id => ({

        set: d => enqueue(() =>
          write({
            action: 'set',
            id,
            data: d
          }, () => {
            rows = rows
              .filter(x => x.id !== id)
              .concat({ ...d, id });

            fireRows();
          })
        ),

        update: d => enqueue(() =>
          write({
            action: 'update',
            id,
            data: d
          }, () => {
            rows = rows.map(x =>
              x.id === id
                ? { ...x, ...d, id }
                : x
            );

            fireRows();
          })
        ),

        delete: () => enqueue(() =>
          write({
            action: 'delete',
            id
          }, () => {
            rows = rows.filter(x => x.id !== id);
            fireRows();
          })
        )
      }),

      onSnapshot: fn => {
        cs.push(fn);
        start();
        fn(snap());

        return () => {
          cs = cs.filter(f => f !== fn);
        };
      }
    }),

    doc: () => ({
      set: d => enqueue(() =>
        write({
          action: 'config',
          data: d
        }, () => {
          cfg = d;
          fireConfig();
        })
      ),

      onSnapshot: fn => {
        ds.push(fn);
        start();
        fn(cfgSnap());

        return () => {
          ds = ds.filter(f => f !== fn);
        };
      }
    })
  };

  async function ensureAdmin() {
    if (!ADMIN_PAGE) return false;

    for (let i = 0; i < 3; i++) {
      if (!pin) {
        pin = prompt('Masukkan PIN admin:') || '';

        if (!pin) return false;
      }

      try {
        const r = await post({
          action: 'check',
          pin
        });

        if (r.ok) {
          try {
            localStorage.setItem('pin', pin);
          } catch (e) {}

          return true;
        }

      } catch (e) {
        return false;
      }

      pin = '';

      try {
        localStorage.removeItem('pin');
      } catch (e) {}

      alert('PIN salah.');
    }

    return false;
  }

  window.claude = {
    use: async n =>
      n === 'user'
        ? {
            canEdit: async () => ensureAdmin(),
            isOwner: async () => false
          }
        : n === 'db'
        ? DB
        : n === 'downloads'
        ? {
            save: async ({ filename, data }) => {
              const a = document.createElement('a');
              const url = URL.createObjectURL(data);

              a.href = url;
              a.download = filename;

              document.body.appendChild(a);
              a.click();
              a.remove();

              setTimeout(() => {
                URL.revokeObjectURL(url);
              }, 1000);
            }
          }
        : null
  };
})();
