TRIAL TERPISAH — gunakan branch/folder trial, jangan timpa produksi aktif.
1. Salin operator.html, backoffice.html, shim.js dan index.html ke folder trial GitHub.
2. Salin config.js dari aplikasi aktif ke folder trial (URL /exec yang sebenarnya).
3. Backup Google Sheet dan Apps Script. Code.gs mempertahankan aksi backend V2 dan menambah v32read/v32write. Deploy versi baru web app pada Sheet uji coba; arahkan config.js ke URL tersebut.
4. Data lot V3.2 disimpan di tab production_v32, tidak memigrasi data transaksi lama.
5. Backoffice meminta PIN admin. Muat ulang untuk melihat perubahan perangkat lain. Konflik versi ditolak, gunakan Cadangan JSON sebelum reload bila simpan gagal.
6. Rumus RGF 2 dan Tungku 2 belum tervalidasi; hasil ditampilkan kosong. Rumus lain masih trial. Uji browser dan Apps Script live belum dilakukan. Pemeriksaan sintaks Node saja.
7. UI ini berasal dari V3.1, bukan seluruh UI V2; fitur lama yang tidak ada pada V3.1 belum dipindahkan. Jangan gunakan untuk produksi resmi.
