# Dashboard Analitik Kiyaku (Streamlit)

Modul visualisasi dan analitik keuangan Jajanan Kiyaku berbasis **Python + Streamlit** (`app.py`), yang membaca data historis dari tabel `public.analytics_financial_entries` melalui `db.py` (dengan opsi unggah manual CSV/XLSX pada sidebar).

> Untuk panduan setup database PostgreSQL, migrasi `003_analytics_historical_tables.sql`, dan impor CSV, lihat [README.md](../README.md) dan [database/README.md](../database/README.md).

## Integrasi dengan Frontend React (`/analitik`)

Halaman `/analitik` pada frontend React menampilkan dashboard ini melalui `<iframe>` menggunakan variabel environment `VITE_ANALYTICS_DASHBOARD_URL` pada `frontend/.env`:

- **Pengembangan Lokal:**
  ```env
  VITE_ANALYTICS_DASHBOARD_URL=http://localhost:8501
  ```
- **Streamlit Community Cloud:**
  Gunakan URL aplikasi `.streamlit.app` dengan parameter `?embed=true` agar embed iframe berjalan normal tanpa redirect loop `share.streamlit.app` / `share.streamlit.io`:
  ```env
  VITE_ANALYTICS_DASHBOARD_URL=https://<nama-app>.streamlit.app/?embed=true
  ```
## Kerahasiaan Data & Penggunaan Data Dummy
Seluruh proses analisis eksploratif (EDA), temuan bisnis, metrik evaluasi, serta model *forecasting* SARIMAX (`model_forecasting_kiyaku.joblib`) pada proyek ini dibangun dan dilatih menggunakan **data primer transaksi UMKM Kiyaku** secara lokal. 

Demi menjaga kerahasiaan data keuangan dan operasional mitra UMKM, dataset asli (`dataset_final_kiyaku.csv`) tidak dipublikasikan ke dalam repository ini. Sebagai gantinya, repository menyertakan **`dataset_dummy_kiyaku.csv`**data simulasi dengan struktur kolom, tipe data, dan pola musiman yang identik, agar kode pada notebook maupun aplikasi dashboard Streamlit tetap dapat dijalankan (*reproducible*) tanpa error. Untuk pengujian dengan data riil, pengguna dapat mengunggah dataset asli secara langsung melalui fitur *Upload CSV* pada dashboard.

### Catatan Penting
- **Restart Vite:** Setiap kali mengubah `frontend/.env`, hentikan dan jalankan ulang server Vite (`npm run dev`) agar nilai environment terbaru terbaca oleh aplikasi React.
- **Keamanan `.env`:** File `.env` lokal (`frontend/.env` maupun `dashboardAnalitik/.env`) **tidak boleh** di-commit ke Git karena dapat berisi connection string, password, atau konfigurasi sensitif lainnya. Gunakan `.env.example` sebagai template bersama.


