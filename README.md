# Jajanan Kiyaku — POS & Financial Management System

Sistem Point of Sale (POS), perhitungan Harga Pokok Penjualan (HPP), dan manajemen keuangan multi-outlet untuk operasional **Jajanan Kiyaku**.

---

## Daftar Isi

- [1. Project Overview](#1-project-overview)
- [2. Project Description](#2-project-description)
- [3. Technology Stack](#3-technology-stack)
- [4. Project Architecture](#4-project-architecture)
- [5. Folder Structure](#5-folder-structure)
- [6. Database Overview](#6-database-overview)
- [7. Database Modules](#7-database-modules)
- [8. Database Features](#8-database-features)
- [9. Database Documentation Links](#9-database-documentation-links)
- [10. Database Setup Requirements](#10-database-setup-requirements)
- [11. Development Status](#11-development-status)
- [12. Future Development](#12-future-development)
- [13. Security Notes](#13-security-notes)
- [Integrasi Asisten Usaha](#integrasi-asisten-usaha)

---

## 1. Project Overview

**Jajanan Kiyaku POS & Financial Management System** dirancang untuk membantu pengelolaan penjualan harian, pencatatan arus kas antar akun keuangan, perhitungan HPP produk berbasis resep maupun komponen pilihan pelanggan, serta pelaporan kinerja multi-outlet antara outlet pusat dan outlet cabang CFD (*Car Free Day*).

---

## 2. Project Description

Aplikasi memisahkan pencatatan transaksi operasional toko secara terstruktur:
- **Multi-Outlet & Multi-Kanal:** Mendukung outlet pusat (`CENTRAL`) dan cabang CFD (`BRANCH`), serta kanal penjualan `Offline Store` maupun `Online Store` (`WhatsApp`, `GoFood`, `GrabFood`).
- **Manajemen Akun Keuangan & Ledger:** Mengelola akun **Kas Tunai (`CASH`)**, **Rekening Bank (`BANK`)**, dan **Saldo QRIS (`QRIS`)** beserta pencatatan modal awal, tambahan modal, pengeluaran internal maupun eksternal, transfer antar akun, tabungan, investasi, dan penyesuaian saldo.
- **Perhitungan HPP (`FIXED` & `CUSTOM`):**
  - **FIXED:** Biaya total bahan aktif pada resep aktif dibagi `yield_quantity`.
  - **CUSTOM:** Base HPP opsional dari resep dasar ditambah biaya seluruh komponen pilihan pelanggan (`transaction_custom_details`).
  - **Snapshot HPP:** Nilai HPP dan detail komponen disimpan sebagai snapshot historis pada saat transaksi sehingga perubahan harga bahan di masa depan tidak mengubah laporan laba rugi historis.

> **Catatan Ruang Lingkup:** Pada skema database dan aplikasi saat ini, sistem berfokus pada POS, HPP, transaksi keuangan, ledger akun, dan audit trail (tidak mencakup modul *Inventory* atau *Purchase*).

---

## 3. Technology Stack

| Lapisan | Teknologi | Status |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Recharts, Lucide React | Login pemilik, chat, dan kartu laporan harian terhubung ke Express saat mode integrasi aktif. Modul prototipe masih memakai `localStorage`. |
| **Database** | PostgreSQL `17` (`17.11`), PL/pgSQL (`kiyaku_db`) | Skema, trigger, view, & data master terdokumentasi di `database/` |
| **Backend API** | Node.js + Express | Menyediakan login pemilik, laporan harian, dan endpoint chat untuk FastAPI. |
| **Layanan AI** | Python + FastAPI, Gemini API | Teruji lokal dengan pemilih fungsi mock. Gemini live masih menunggu pengujian tim. |

### Menjalankan Frontend Secara Lokal

Aplikasi frontend berada di folder [`frontend/`](./frontend/) (konfigurasi script tersedia pada [`frontend/package.json`](./frontend/package.json)):

1. Masuk ke folder `frontend`:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Jalankan aplikasi dalam mode pengembangan:
   ```bash
   npm run dev
   ```
   Perintah pendukung lain di `frontend/package.json`:
   - `npm run lint` — Pengecekan tipe TypeScript (`tsc --noEmit`)
   - `npm run build` — Build produksi Vite (`vite build`)

---

## 4. Project Architecture

```mermaid
flowchart LR
    UI["Frontend SPA<br/>(React + Vite + TypeScript)"]
    API["Backend REST API<br/>(Node.js + Express)"]
    AI["Asisten Keuangan<br/>(Python + FastAPI)"]
    DB[("PostgreSQL 17<br/>kiyaku_db (Asia/Jakarta)")]

    UI -- "Login pemilik, chat, laporan harian" --> API
    API -- "Permintaan chat" --> AI
    AI -- "Baca laporan harian" --> API
    API -- "SQL / Pool" --> DB
```

- **Frontend (`frontend/`):** Menyediakan antarmuka Dashboard, Transaksi POS, Produk & HPP, Keuangan, Outlet, Laporan, dan Pengaturan Profil.
- **Database (`database/`):** Menegakkan integritas finansial dan HPP langsung pada lapisan database melalui `CHECK` constraint, `FOREIGN KEY`, trigger siklus hidup transaksi (`DRAFT -> COMPLETED / CANCELLED`), ledger `account_transactions`, view saldo `v_account_balances`, serta `transaction_audit_logs`.
- **Backend (`backend/`):** Express menyediakan autentikasi pemilik dan endpoint yang dipakai integrasi asisten. Laporan tim memakai PostgreSQL melalui konfigurasi Express.
- **Layanan AI (`ai-service/`):** FastAPI memilih fungsi laporan dan menyusun jawaban dari angka Express. Konfigurasi dan kontrak API ada di [README AI](./ai-service/README.md).

---

## 5. Folder Structure

```text
kiyaku/
├── README.md                                  # Dokumentasi utama project
├── .gitignore                                 # Aturan Git root (proteksi kredensial & backup sensitif)
├── backend/                                   # Backend Express
├── ai-service/                                # Layanan FastAPI dan README AI
├── docs/
│   ├── README.md                              # Indeks pusat dokumentasi proyek
│   └── HASIL-UJI-ASISTEN-WEEK4.md              # Bukti tes dan status pengujian tim
├── database/
│   ├── README.md                              # Ikhtisar arsitektur & inventaris database kiyaku_db
│   ├── exports/
│   │   └── kiyaku_db.sql                      # Arsip dump Plain SQL asli (PostgreSQL 17.11)
│   └── documentation/
│       ├── schema.md                          # Dokumentasi 23 tabel, kolom, constraint, sequence, & ERD
│       ├── functions-triggers.md              # Dokumentasi 13 definisi function & 21 trigger
│       ├── views-indexes.md                   # Dokumentasi view v_account_balances & 18 index eksplisit
│       ├── seeds.md                           # Dokumentasi 7 tabel data master hasil export
│       └── testing.md                         # Catatan status pengujian & skenario verifikasi DB
└── frontend/                                  # Aplikasi frontend React + Vite + TypeScript
    ├── package.json
    └── src/
```

---

## 6. Database Overview

- **Database Name:** `kiyaku_db`
- **DBMS:** PostgreSQL `17` (export dump dibuat menggunakan `pg_dump` `17.11`)
- **Timezone:** `Asia/Jakarta`
- **Sumber Kebenaran Utama:** [`database/exports/kiyaku_db.sql`](./database/exports/kiyaku_db.sql)

| Objek Database | Jumlah Aktual |
| :--- | :---: |
| Tabel | `23` |
| Sequence Identity | `23` |
| Primary Key | `23` |
| Unique Constraint | `21` |
| Foreign Key | `33` |
| Check Constraint | `27` |
| View | `1` (`v_account_balances`) |
| Function | `13` (`12` nama + `1` overload `fn_get_product_base_hpp`) |
| Trigger | `21` |
| Index Eksplisit (`CREATE INDEX`) | `18` |

---

## 7. Database Modules

1. **Akses Pengguna & Outlet (`roles`, `users`, `outlets`, `user_outlets`):** Pembagian peran (`ADMIN_PUSAT`, `KASIR`) dan pemetaan akses ke outlet pusat (`CENTRAL`) maupun cabang CFD (`BRANCH`).
2. **Katalog Produk, Harga Kanal, & Ketersediaan (`categories`, `products`, `outlet_products`, `sales_channels`, `product_prices`):** Pengelolaan harga per kanal penjualan offline/online serta ketersediaan produk per outlet.
3. **Bahan Baku, Resep, & Komponen Custom (`ingredients`, `product_recipes`, `product_recipe_details`, `product_custom_components`):** Pengelolaan resep ber-versi dengan periode efektif (`effective_from` – `effective_until`) dan opsi komponen pilihan untuk produk `CUSTOM`.
4. **Transaksi & Snapshot HPP (`transaction_types`, `transactions`, `transaction_details`, `transaction_custom_details`):** Pencatatan penjualan, modal, pengeluaran, transfer antar akun, tabungan, investasi, dan penyesuaian saldo dengan snapshot HPP tetap saat transaksi.
5. **Pembayaran, Buku Besar & Audit (`payment_methods`, `payments`, `accounts`, `account_transactions`, `expense_categories`, `transaction_audit_logs`, `v_account_balances`):** Satu metode pembayaran per transaksi penjualan, pergerakan saldo `IN`/`OUT`, kalkulasi saldo real-time, dan jejak audit JSONB yang *immutable*.

---

## 8. Database Features

- **Proteksi Siklus Hidup Transaksi:** Perubahan detail item, komponen custom, pembayaran, dan ledger hanya diizinkan saat transaksi berstatus `DRAFT`; transaksi tidak dapat dihapus (`DELETE` ditolak) dan terkunci permanen setelah `COMPLETED` atau `CANCELLED`.
- **Otomatisasi & Validasi HPP (`FIXED` & `CUSTOM`):** Pengisian otomatis `base_hpp_snapshot`, snapshot komponen custom, kalkulasi ulang `hpp_snapshot`, serta validasi akhir sebelum status menjadi `COMPLETED`.
- **Validasi Konsistensi Pembayaran & Ledger:** Setiap `SALE` `COMPLETED` diverifikasi memiliki tepat satu record `payments` sebesar `gross_amount` dan ledger `IN` sebesar `net_amount`; `EXPENSE` `INTERNAL` mengurangi akun sumber, sedangkan `EXPENSE` `EXTERNAL` tercatat pada laporan bisnis tanpa memotong saldo akun internal.
- **Audit Trail Permanen:** Trigger `AFTER INSERT OR UPDATE` mencatat snapshot `old_values` dan `new_values` dalam format `jsonb` ke `transaction_audit_logs` yang dilindungi terhadap `UPDATE`/`DELETE`.

---

## 9. Database Documentation Links

- [Ikhtisar Database (`database/README.md`)](./database/README.md)
- [Skema Tabel & ERD (`database/documentation/schema.md`)](./database/documentation/schema.md)
- [Function & Trigger (`database/documentation/functions-triggers.md`)](./database/documentation/functions-triggers.md)
- [View & Index (`database/documentation/views-indexes.md`)](./database/documentation/views-indexes.md)
- [Data Master & Seed (`database/documentation/seeds.md`)](./database/documentation/seeds.md)
- [Status & Rencana Uji Database (`database/documentation/testing.md`)](./database/documentation/testing.md)
- [File Export SQL Asli (`database/exports/kiyaku_db.sql`)](./database/exports/kiyaku_db.sql)
- [Indeks Dokumentasi Proyek (`docs/README.md`)](./docs/README.md)
- [Folder Aplikasi Frontend (`frontend/`)](./frontend/)

---

## 10. Database Setup Requirements

Untuk menampung atau memulihkan skema `kiyaku_db` pada lingkungan pengembangan lokal:
- **PostgreSQL:** Versi `17` (dump dibuat pada PostgreSQL `17.11` dengan `pg_dump` `17.11`).
- **Nama Database:** `kiyaku_db`.
- **Timezone Server / Session:** `Asia/Jakarta` (`UTC+7`).
- **Encoding:** `UTF8`.
- **Arsip Restore:** Tersedia di [`database/exports/kiyaku_db.sql`](./database/exports/kiyaku_db.sql) (menggunakan perintah standar `psql` pada database kosong `kiyaku_db`; belum dijalankan pada sesi pengorganisasian ini).

---

## 11. Development Status

- **Frontend (`frontend/`):** UI/UX dan modul fungsional berjalan pada sisi klien menggunakan `localStorage`; beberapa penyempurnaan validasi bisnis lanjutan (konsistensi diskon 100%, sumber dana eksternal, validasi harga produk & kalkulator margin) masih berlangsung secara bertahap.
- **Database (`database/`):** Skema PostgreSQL 17 (`23` tabel, `13` function, `21` trigger, `1` view, `18` index eksplisit) dan data master awal sudah dirancang serta didokumentasikan berdasarkan file export aktual.
- **Backend (`backend/`):** Login pemilik, laporan harian, dan alur chat Express → FastAPI sudah berjalan di demo lokal. PostgreSQL tim dan Gemini live masih menunggu pengujian.

---

## 12. Future Development

1. Verifikasi backend REST API Express dengan PostgreSQL tim.
2. Lanjutkan integrasi autentikasi dan akses lintas peran serta outlet sesuai skema tim.
3. Sinkronisasi alur transaksi antara frontend dan backend (termasuk peninjauan aturan `gross_amount > 0` pada trigger/constraint apabila fitur diskon 100% / Rp0 diberlakukan di produksi).
4. Penyusunan skrip migrasi terstruktur dan eksekusi pengujian integrasi database end-to-end.

---

## 13. Security Notes

- **Jangan commit file environment maupun kredensial:** `.env`, `.env.*`, password database, JWT secret, maupun API key dilindungi oleh [`.gitignore`](./.gitignore) root dan [`frontend/.gitignore`](./frontend/.gitignore).
- **Kebersihan Export SQL:** Arsip [`database/exports/kiyaku_db.sql`](./database/exports/kiyaku_db.sql) saat ini tidak memuat data tabel `users` (`password_hash`) maupun catatan transaksi pelanggan; dump atau backup di masa mendatang yang berisi data produksi/PII tidak boleh di-commit ke repository publik.
- **Audit & Integritas Data:** Proteksi trigger database menolak pengubahan/penghapusan riwayat transaksi final (`COMPLETED`/`CANCELLED`) serta melindungi tabel `transaction_audit_logs`.

---

## Integrasi Asisten Usaha

Bagian ini menjelaskan alur asisten dan cara menjalankan pengujian bersama tim. Kontrak API, konfigurasi Gemini, dan detail batas permintaan ada di [README AI](./ai-service/README.md). Bukti pengujian lengkap ada di [catatan hasil uji asisten](./docs/HASIL-UJI-ASISTEN-WEEK4.md).

### Alur

1. Layar login yang sudah ada mengirim nama pengguna dan kata sandi pemilik ke Express. Token pemilik dipegang di memori tab dan dibuang pada logout atau reload. Tidak ada kunci di frontend.
2. Chat **Asisten Usaha** memanggil `POST /api/v1/ai/ask` dengan `source: "express"`. Express memeriksa akses owner dan meneruskan ke FastAPI. Jika URL FastAPI atau URL laporan kosong, chat menampilkan pesan layanan tidak tersedia. Tombol rekomendasi HPP prototipe yang sudah ada tetap terpisah dari jalur laporan ini.
3. FastAPI menolak topik yang tidak relevan sebelum memanggil Gemini atau membaca laporan. Gemini hanya boleh mengonfirmasi fungsi yang sudah disetujui server, meminta klarifikasi, atau menolak. FastAPI membaca `GET /api/v1/reports/daily?date=YYYY-MM-DD` dengan token pemilik yang diteruskan di jaringan privat. Respons laporan tidak dikirim ke Gemini. Saat memakai `ASSISTANT_MODE=mock`, pemilih fungsi berjalan lokal dan data tetap dari Express bila `KIYAKU_REPORTS_URL` diaktifkan.
4. Di **Keuangan**, kartu Pendapatan, Pengeluaran, dan Laba Bersih memakai API yang sama untuk **satu tanggal dan Semua Outlet**. Grafik, tabel, periode multihari, filter per lokasi, dan modul lain tidak dimigrasikan di patch ini. Jika permintaan harian gagal, kartu itu menampilkan “Belum tersedia”, bukan angka lokal.
5. Selisih kas dihitung dari sesi yang ditutup pada tanggal yang sama, zona waktu WIB. Sesi belum tutup menghasilkan nilai kosong, bukan nol. Rumus laba di versi integrasi mengikuti Express saat ini (pemasukan dikurangi pengeluaran); tim perlu memastikan rumus ini yang disetujui untuk menggantikan perhitungan HPP frontend lama.

### Jalankan untuk tes tim

Gunakan database PostgreSQL **khusus pengujian** dengan skema backend dan akun pemilik yang sudah disiapkan tim. Skema yang dipakai layanan Express ada di [migrasi backend](./backend/src/db/migrations/001_init_schema.sql). Jangan jalankan migrasi/seed terhadap database produksi. Pastikan ada satu tanggal bertanggal WIB dengan transaksi dan sesi kas tertutup.

- **Express** (folder `backend`): `npm ci`, isi konfigurasi database dan JWT di server, set `HOST=127.0.0.1`, `PORT=5700` dan `FASTAPI_CHAT_URL=http://127.0.0.1:8010/api/v1/assistant/chat`, lalu `npm start`.
- **FastAPI** (folder `ai-service`): pakai virtualenv Python, instal `requirements.txt`, set `KIYAKU_REPORTS_URL=http://127.0.0.1:5700/api/v1/reports/daily`. Untuk Gemini sungguhan, set `ASSISTANT_MODE=gemini`, `GEMINI_MODEL` yang aktif untuk akun tim, dan `GEMINI_API_KEY` sebagai secret di server. Jalankan `python -m uvicorn main:app --host 127.0.0.1 --port 8010`. Jangan buka FastAPI langsung ke internet; komunikasi antarlayanan harus lewat jaringan tepercaya.
- **Frontend** (folder `frontend`): `npm ci`, lalu `VITE_KIYAKU_BACKEND_URL=http://127.0.0.1:5700/api/v1 npm run dev`. Masuk dengan akun pemilik Kiyaku. Buka **Keuangan → Semua Outlet → pilih tepat satu tanggal**, kemudian tanya di chat: “Berapa laba 2026-12-08?” (ganti dengan tanggal uji). Jangan melaporkan data simulasi sebagai data UMKM.

### Bukti pengujian lokal · 11 Desember 2026

- Frontend: build Vite dan pemeriksaan TypeScript lulus.
- Backend: 31 tes Express lulus. FastAPI: 17 tes lulus, termasuk perlindungan prompt injection dengan respons Gemini tiruan dan pencegahan penggunaan angka demo saat URL integrasi kosong.
- Uji HTTP pada paket demo lokal melalui Express dan FastAPI, dengan repositori laporan uji: 16/16 pertanyaan di luar konteks ditolak tanpa pembacaan laporan. Lihat [daftar 16 pertanyaan dan hasilnya](./ai-service/README.md#hasil-uji-pertanyaan-di-luar-konteks).
- Lima metrik chat sama dengan respons Laporan Harian Express pada tanggal uji. Laba Rp200.000, selisih tunai −Rp5.000 dan QRIS Rp0. Tanggal tanpa laporan dan sesi yang belum ditutup tidak dipalsukan menjadi Rp0. Express memberi respons 503 yang jelas ketika FastAPI dihentikan.
- ZIP Week 4 membatasi chat **10 pertanyaan per 60 detik per akun pemilik**. Permintaan berikutnya mendapat HTTP 429 dan chat menampilkan waktu tunggu. Detail ada di README AI.

Jalankan tes Express dengan `npm --prefix backend test` dan tes FastAPI sesuai [README AI](./ai-service/README.md). Demo browser dengan data simulasi sudah lulus. PostgreSQL tim, Gemini live, dan akses FastAPI dari backend tim secara online masih menunggu verifikasi.
