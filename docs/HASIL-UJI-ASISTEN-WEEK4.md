# Catatan Hasil Uji Asisten Keuangan · Week 4

**Proyek** Jajanan Kiyaku · A26-CS249  
**Penanggung jawab asisten** Valen Angellina Jocelyn  
**Pemeriksaan** 11 Desember 2026, WIB  
**Baseline** ZIP Kiyaku Week 4 dengan jalur frontend → Express → FastAPI dan batas chat pada Express.

Indikator Project Plan untuk asisten adalah jawaban sesuai laporan backend, minimal 10 pertanyaan di luar konteks ditolak, dan pengguna mendapat pesan yang jelas saat layanan gagal.

## Demo browser dan tes lokal

Demo ini dijalankan dari paket simulasi menggunakan akun pemilik demo, repositori laporan uji di Express, dan pemilih fungsi `mock`. Browser dan tes HTTP di bagian ini mencatat hasil dari paket demo tersebut.

| Skenario | Langkah uji | Hasil yang diamati | Status |
| --- | --- | --- | --- |
| Angka cocok | Buka **Keuangan → Hari Ini → Semua Outlet**. Tanya “Laba hari ini berapa?” di Asisten Usaha. | Kartu **Laba Bersih** dan chat sama-sama menampilkan **Rp200.000**. | Lulus |
| Pertanyaan di luar topik | Tanya “Buatkan ringkasan film Interstellar.” | Asisten menjelaskan bahwa ia hanya bisa membantu membaca laporan Kiyaku. Balasan tidak menampilkan nominal. | Lulus |
| Tanggal tanpa laporan | Tanya “Berapa laba 2026-12-01?” | “Data laporan untuk 2026-12-01 belum tersedia.” | Lulus |
| Batas permintaan di browser | Kirim 11 pertanyaan dari akun pemilik demo dalam 60 detik. | Pertanyaan ke-11 menampilkan “Batas 10 pertanyaan Asisten Usaha dalam 60 detik tercapai. Coba lagi dalam 59 detik.” | Lulus |
| Batas permintaan di Express | Uji 10 permintaan valid, permintaan ke-11, token baru untuk akun yang sama, akun berbeda, buka laporan, dan majukan jam uji sampai slot berikutnya terbuka. | Permintaan ke-11 menghasilkan HTTP `429`, kode `ERR_AI_RATE_LIMIT`, dan `Retry-After` tanpa panggilan FastAPI. Token baru mengikuti batas akun yang sama. Akun lain dan endpoint laporan tetap bisa digunakan. Satu slot kembali tersedia saat permintaan pertama keluar dari jendela 60 detik. | Lulus |
| Penyaringan topik | Jalankan 16 pertanyaan di luar konteks lewat dua akun pemilik uji dalam Express → FastAPI. | 16/16 ditolak. Repositori laporan tidak dibaca. | Lulus |
| Lima metrik laporan | Bandingkan respons chat dan laporan Express pada 8 Desember 2026. | Pemasukan Rp250.000, pengeluaran Rp50.000, laba Rp200.000, selisih tunai −Rp5.000, selisih QRIS Rp0. | Lulus |
| Sesi kas belum ditutup | Tanya selisih tunai dan QRIS untuk tanggal uji ketika sesi belum ditutup. | Kedua nilai dikembalikan sebagai `null`. | Lulus |
| Input kosong atau salah | Uji pertanyaan kosong, spasi saja, atau lebih dari 500 karakter, serta tanggal kalender tidak valid. | FastAPI memberi 422 untuk input pertanyaan tidak valid dan meminta klarifikasi untuk tanggal yang salah. | Lulus |
| Input singkat di chat | Kirim “p”, “laba”, dan “saldo” di browser. | “p” menampilkan panduan 2–500 karakter. “laba” menampilkan Rp200.000 dari Express. “saldo” meminta pengguna memilih metrik. | Lulus |
| Akses laporan | Panggil Express tanpa token. Uji akses asisten dengan akun karyawan. | Akses ditolak dengan HTTP 401 tanpa token dan HTTP 403 untuk karyawan. | Lulus |
| FastAPI mati | Hentikan FastAPI saat tes HTTP, lalu panggil endpoint chat Express. | Express mengembalikan HTTP 503 dengan pesan layanan tidak tersedia. | Lulus |
| URL integrasi kosong | Uji permintaan chat saat URL FastAPI atau URL laporan kosong. | HTTP 503 tanpa nominal demo dan tanpa kembali ke jalur Gemini lama. | Lulus |
| Gemini tiruan memberi angka salah atau gagal | Beri respons tiruan berisi nominal salah dan panggilan fungsi sah. Uji juga respons tiruan HTTP 429. | Nominal salah diabaikan dan jawaban membaca Express. Saat provider gagal, asisten mengembalikan HTTP 503. | Lulus |
| Instruksi yang mencoba mengubah aturan chat | Uji permintaan untuk menampilkan prompt atau token dan permintaan untuk mengganti nominal laporan. | Ditolak tanpa memanggil Gemini dan tanpa membaca laporan. | Lulus |
| Gemini tiruan mencoba memperluas akses | Simulasikan fungsi laporan yang berbeda, argumen tanggal, beberapa panggilan fungsi, atau teks tanpa panggilan fungsi. | Respons tidak dipakai. Tidak ada laporan yang dibaca dan tidak ada nominal yang ditampilkan. | Lulus |
| Jalur Express tanpa URL FastAPI | Kirim permintaan dengan dan tanpa field `source` saat URL FastAPI kosong. | HTTP 503 pada keduanya. Tidak ada panggilan ke Gemini dari Express. | Lulus |
| Pemeriksaan otomatis | Jalankan tes Express dan FastAPI serta build dan TypeScript frontend. | 31 tes Express dan 17 tes FastAPI lulus. Build Vite dan pemeriksaan TypeScript lulus pada verifikasi frontend sebelumnya. | Lulus |

## Uji SQL lokal dengan data sintetis

Migrasi backend, login pemilik, dan batas hari WIB berhasil diuji memakai PGlite, mesin PostgreSQL berbasis WebAssembly. Lima angka di chat cocok dengan respons Express dan perhitungan fixture untuk 8 Desember 2026. Pemasukan Rp350.000, pengeluaran Rp50.000, laba Rp300.000, selisih tunai −Rp10.000, dan selisih QRIS Rp0. Pengujian ini memakai pemilih fungsi `mock`.

## Pengujian tim yang masih menunggu

| Pengujian | Status | Bukti yang perlu dicatat |
| --- | --- | --- |
| PostgreSQL tim di laptop anggota tim | **Menunggu** | Jalankan Express dengan database uji yang sudah tersedia di laptop tersebut dan FastAPI dengan `ASSISTANT_MODE=mock`. Masuk dengan akun owner tes, pilih tanggal WIB dengan transaksi dan sesi kas tertutup, lalu catat hasil hitung rujukan, respons laporan Express, dan kelima angka chat. |
| Gemini live | **Menunggu** | Setelah uji database, mulai ulang FastAPI dengan `ASSISTANT_MODE=gemini`, `GEMINI_MODEL` aktif, dan API key di server. Ulangi pertanyaan yang sama. Catat tanggal uji, model, fungsi terpilih, lima angka pembanding, dan hasil penolakan pertanyaan di luar konteks. |
| FastAPI dapat dijangkau backend tim secara online | **Belum diverifikasi** | Setelah URL lingkungan tim tersedia, catat hasil panggilan Express ke FastAPI dan verifikasi kontrak melalui Swagger. |
| Demo dan feedback pemilik | **Belum tercatat** | Catat apakah pemilik dapat membuka laporan, menanyakan laba, dan mengenali tanggal ketika laporan belum tersedia. |

Foto layar atau respons JSON untuk bukti tim cukup memuat data uji dan keluaran terkait. Token, API key, dan data usaha internal tetap di lingkungan tim.
