# GNG Hub: panduan terbit ke GitHub Pages

Fail dalam folder ini sudah siap. Tiada langkah build, hanya upload.

## 1. Buat repo dan upload
1. Di GitHub (akaun/org GNG), buat repo baharu, contoh `gng-hub`.
2. Upload semua fail dalam folder ini (index.html, folder css dan js) ke root repo.
3. Settings, Pages, Source: "Deploy from a branch", branch `main`, folder `/ (root)`. Simpan.
4. Selepas 1-2 minit alamat app muncul, contoh `https://gengngajiglobal.github.io/gng-hub/`.

Repo akan public (Pages percuma memerlukan itu). Itu selamat: kod tiada rahsia, kunci dalam `js/config.js` ialah kunci "publishable" yang memang direka untuk frontend, dan data dilindungi RLS dalam Supabase. Jangan sekali-kali letak kunci `service_role` dalam repo.

## 2. Tetapan Supabase (projek GNG-Hub)
1. Authentication, URL Configuration: letak alamat app tadi pada **Site URL** dan tambah juga dalam **Redirect URLs** (tanpa ini pautan emel pengesahan dan reset kata laluan akan salah).
2. Authentication, tetapan kata laluan: naikkan panjang minimum kepada 8 atau lebih, dan hidupkan **Leaked Password Protection** jika plan anda membenarkan (tak pasti sama ada ada pada plan percuma).
3. Biarkan **Confirm email** hidup.

## 3. Akaun pertama
1. Buka app, pilih "Daftar akaun" dengan `muhdkhalaf@gengngajiglobal.com`. Emel ini sudah ada dalam senarai putih sebagai manager dengan semua jabatan.
2. Sahkan melalui emel, kemudian log masuk.
3. Menu Pengguna, "Daftarkan emel": masukkan emel ketua jabatan dan staf, pilih peranan dan jabatan. Mereka daftar sendiri dengan emel itu dan terus dapat akses jabatan masing-masing.

Emel yang tak didaftarkan boleh buat akaun tetapi tak nampak sebarang data.

## 4. Kemas
- Padam projek Supabase `Outreach-PRM-TEST` (sudah dijeda) melalui Project Settings, General, Delete project.
- Projek produksi `Outreach-PRM` tidak disentuh.

## Siapa nampak apa
| Peranan | Tugasan, kalendar | CRM SuLoh | Pengguna |
|---|---|---|---|
| Manager | semua jabatan | ya | ya |
| Ketua / staf jabatan SuLoh | jabatan sendiri | ya | tidak |
| Ketua / staf jabatan lain | jabatan sendiri | tidak | tidak |

Acara "Syarikat" (tanpa jabatan) boleh dibaca semua yang berdaftar, diurus manager sahaja. Semua semakan dibuat di pelayan (RLS), bukan hanya dalam menu.
