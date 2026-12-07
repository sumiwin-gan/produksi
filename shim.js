/* Penghubung ke Google Sheets (Apps Script).
   Production Management System V2.0 */

(function () {
  const API = window.API_URL;
  const ADMIN_PAGE = window.IS_ADMIN_PAGE === true;

  let pending = 0, revision = 0, pulling = false;
  let rows = [], cfg, cs = [], ds = [], started = false, pin = '';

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

  const fire = () => {
    cs.forEach(f => f(snap()));
    ds.forEach(f => f(cfgSnap()));
  };

  async function pull() {
    if (pending || pulling) return;

    pulling = true;
    const version = revision;

    try {
      const r = await fetch(API).then(r => r.json());

      if (!r.ok || pending || version !== revision) return;

      const nextRows = r.rows || [];

      const nextCfg =
        r.config && Object.keys(r.config).length
          ? r.config
          : undefined;

      const rowsChanged =
        JSON.stringify(rows) !== JSON.stringify(nextRows);

      const cfgChanged =
        JSON.stringify(cfg) !== JSON.stringify(nextCfg);

      rows = nextRows;
      cfg = nextCfg;

      if (rowsChanged) {
        cs.forEach(f => f(snap()));
      }

      if (cfgChanged) {
        ds.forEach(f => f(cfgSnap()));
      }

    } catch (e) {
    } finally {
      pulling = false;
    }
  }

  function start() {
    if (started) return;

    started = true;
    pull();

    setInterval(() => {
      if (!document.hidden) pull();
    }, 5000);
  }

  async function write(b) {
    const r = await post(Object.assign({ pin }, b));

    if (!r.ok) {
      pull();
      throw new Error(r.error || 'Gagal menyimpan');
    }
  }

  const local = fn => {
    fn();
    fire();
  };

  const DB = {
    collection: () => ({
      doc: id => ({

        set: async d => {
          local(() => {
            rows = rows
              .filter(x => x.id !== id)
              .concat({ id, ...d });
          });

          await write({
            action: 'set',
            id,
            data: d
          });
        },

        update: async d => {
          local(() => {
            rows = rows.map(x =>
              x.id === id
                ? { ...x, ...d }
                : x
            );
          });

          await write({
            action: 'update',
            id,
            data: d
          });
        },

        delete: async () => {
          local(() => {
            rows = rows.filter(x => x.id !== id);
          });

          await write({
            action: 'delete',
            id
          });
        }
      }),

      onSnapshot: fn => {
        cs.push(fn);
        start();
        fn(snap());
        return () => {};
      }
    }),

    doc: () => ({
      set: async d => {
        pending++;
        revision++;

        try {
          await write({
            action: 'config',
            data: d
          });

          cfg = JSON.parse(JSON.stringify(d));

          ds.forEach(f => f(cfgSnap()));

        } finally {
          pending--;
          revision++;
          pull();
        }
      },

      onSnapshot: fn => {
        ds.push(fn);
        start();
        fn(cfgSnap());
        return () => {};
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

              a.href = URL.createObjectURL(data);
              a.download = filename;

              document.body.appendChild(a);
              a.click();
              a.remove();
            }
          }
        : null
  };
})();
