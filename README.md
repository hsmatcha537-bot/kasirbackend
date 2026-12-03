# Backend Aplikasi Kasir / POS Modern (Model Subscription & Offline Sync)

Backend RESTful API untuk aplikasi kasir modern (Point of Sale) yang mendukung **Model Bisnis Berbayar (Subscription / Lisensi Perangkat)**, sistem **100% Offline-Ready** pada smartphone Android, **Sinkronisasi Multi-Kasir via WiFi Lokal**, serta **Backup & Restore Cloud**.

Struktur folder dan arsitektur backend ini mengadopsi pola MVC modular bersih berbasis **Express.js, Supabase (PostgreSQL), dan Midtrans Payment Gateway** yang terinspirasi dari standar [creative_signal_backend](https://github.com/maderisza574/creative_signal_backend).

---

## 🚀 Fitur Utama & Modul Sistem

### 1. Model Berbayar & Lisensi Perangkat
* **Paket Langganan (Subscription Plans)**: Bulanan, Tahunan, dan Sekali Beli (Lifetime).
* **Payment Gateway (Midtrans)**: Mendukung pembayaran otomatis via QRIS (GoPay/ShopeePay), Bank Transfer (BCA, Mandiri, BNI, BRI), Kartu Kredit, dan Indomaret/Alfamart.
* **Aktivasi Lisensi Perangkat**: Kunci lisensi terikat dengan Hardware UUID HP Android (`device_id`).
* **Pindah HP**: Fitur transfer lisensi ke smartphone baru dengan validasi kepemilikan toko.

### 2. POS / Kasir & Struk
* Transaksi cepat barcode scan, diskon item & diskon total (Rp / %), perhitungan pajak otomatis, dan ongkir.
* Metode pembayaran: Tunai, Transfer, QRIS, Custom, Split Payment, dan Piutang.
* Format struk standar ESC/POS thermal Bluetooth 58mm & 80mm.
* Simpan transaksi (Hold / Pending) dan Refund / Pembatalan dengan pengembalian stok otomatis.

### 3. Produk & Manajemen Stok
* Multi-varian (warna, ukuran), multi-satuan (pcs, lusin, kg, dus), harga grosir bertingkat (price tiers).
* Qty desimal (misal: 0.5 kg telur, 0.25 m kain).
* Pelacakan Serial Number (IMEI konter HP / elektronik).
* Batch & Tanggal Kadaluarsa (Expired date alert) untuk apotek & sembako.
* Audit mutasi stok keluar-masuk (Penjualan, PO, Penyesuaian/Opname, Retur).

### 4. Pelanggan & RFM Analysis
* Database pelanggan, riwayat belanja, dan batas kredit (credit limit).
* Pencatatan piutang belanja dan pelunasan piutang bertahap.
* **RFM Analysis Otomatis**: Segmentasi pelanggan cerdas (*Champion, Loyal, Potential, At-Risk, Lost*).

### 5. Promosi Otomatis
* **Tebus Murah**: Diskon khusus produk tertentu dengan syarat minimal total belanja.
* **Beli X Gratis Y**: 4 tipe skenario promo (Buy 1 Get 1 Free, Beli A Gratis B, Diskon % item ke-N).
* **Harga Bertingkat**: Diskon bertingkat berdasarkan kuantitas beli.

### 6. Pre-Order (PO)
* Pencatatan pesanan inden/PO, jadwal tanggal pengambilan (*pickup date*), uang muka (DP), pelunasan, dan status pengerjaan (*pending, in_progress, ready, completed*).

### 7. Supplier & Pembelian
* Database supplier, Purchase Order (PO), penerimaan barang dengan penambahan stok otomatis ke gudang/toko, dan pencatatan hutang supplier.

### 8. Konsinyasi (Titip-Jual)
* Manajemen barang titip-jual dari pihak ketiga.
* Tracking otomatis barang terjual vs sisa stok.
* Settlement rutin: perhitungan bagi hasil penjualan dan komisi toko.

### 9. Manajemen Shift Kasir & Pengeluaran
* Buka/tutup shift kasir dengan modal awal (*opening cash*).
* Rekonsiliasi kas laci otomatis: perbandingan uang kas riil vs kas sistem (*cash difference / selisih kas*).
* Pencatatan pengeluaran operasional toko (*expenses*) beserta kategori dan lampiran foto nota.

### 10. Multi-Kasir Sync & Cloud Backup
* **Pull Master Data**: Download seluruh data produk & promo untuk disimpan di SQLite HP.
* **Push Offline Transactions**: Pengiriman antrean transaksi offline saat HP terhubung ke internet.
* **Cloud Backup & Restore**: Upload dan download file database lokal (`.db` / `.sqlite` / `.json`) secara aman.

### 11. Laporan Lengkap (20+ Jenis Laporan)
* **Ringkasan Eksekutif (8 KPI)**: Omset kotor, Transaksi, Nilai Keranjang Rata-rata (AOV), Total Diskon, HPP, Laba Bersih, Beban Operasional, Total Piutang Aktif.
* Penjualan per Periode, Produk, Varian, Kategori, Kasir, dan Metode Pembayaran.
* Laba Rugi (*Profit & Loss*), Arus Kas (*Cash Flow*), dan Margin Produk.
* Best & Worst Performers (Top 10 produk terlaris & produk macet).
* Peringatan stok menipis dan batch kadaluarsa.

---

## 📁 Struktur Folder Project

Mengikuti standar arsitektur `creative_signal_backend`:

```text
kasirmobilebackend/
├── database/
│   └── schema.sql              # Skema DDL Supabase PostgreSQL lengkap
├── src/
│   ├── config/
│   │   ├── midtrans.js         # Konfigurasi Midtrans Snap & Core API
│   │   └── supabase.js         # Inisialisasi Supabase Client
│   ├── controllers/
│   │   ├── auth.js             # Controller Auth, Register Toko & Staf
│   │   ├── consignment.js      # Controller Konsinyasi Titip-Jual
│   │   ├── customer.js         # Controller Pelanggan, Piutang & RFM
│   │   ├── license.js          # Controller Aktivasi & Pindah Lisensi Device
│   │   ├── preorder.js         # Controller Pesanan Pre-Order
│   │   ├── product.js          # Controller Produk, Varian, Multi-satuan & Stok
│   │   ├── promo.js            # Controller Promo Tebus Murah & Buy X Get Y
│   │   ├── report.js           # Controller 20+ KPI & Analisis Bisnis
│   │   ├── shift.js            # Controller Shift Kasir & Pengeluaran
│   │   ├── store.js            # Controller Pengaturan Toko & Struk
│   │   ├── subscription.js     # Controller Paket Langganan & Midtrans
│   │   ├── supplier.js         # Controller Supplier & Purchase Order
│   │   ├── sync.js             # Controller Offline Sync & Backup Cloud
│   │   └── transaction.js      # Controller POS Transaksi & Cetak Struk
│   ├── middleware/
│   │   ├── auth.js             # JWT Authentication & RBAC Check
│   │   └── uploadFile.js       # Multer File Upload (Bukti & Backup DB)
│   ├── models/
│   │   ├── auth.js
│   │   ├── consignment.js
│   │   ├── customer.js
│   │   ├── license.js
│   │   ├── preorder.js
│   │   ├── product.js
│   │   ├── promo.js
│   │   ├── report.js
│   │   ├── shift.js
│   │   ├── store.js
│   │   ├── subscription.js
│   │   ├── supplier.js
│   │   ├── sync.js
│   │   └── transaction.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── consignment.js
│   │   ├── customer.js
│   │   ├── index.js            # Router Navigation Utama
│   │   ├── license.js
│   │   ├── preorder.js
│   │   ├── product.js
│   │   ├── promo.js
│   │   ├── report.js
│   │   ├── shift.js
│   │   ├── store.js
│   │   ├── subscription.js
│   │   ├── supplier.js
│   │   ├── sync.js
│   │   └── transaction.js
│   └── utils/
│       ├── generateKeys.js     # Generator License Key, Invoice & PO Number
│       └── wrapper.js          # Standarisasi Respon JSON API
├── uploads/                    # Direktori penyimpanan file upload lokal
├── .env.example                # Template konfigurasi environment
├── index.js                    # Entry Point Express Server
└── package.json
```

---

## 🛠️ Instalasi & Konfigurasi

### 1. Clone & Install Dependensi
```bash
npm install
```

### 2. Konfigurasi Environment (`.env`)
Salin file `.env.example` ke `.env` dan lengkapi kredensial:
```env
PORT=3001
NODE_ENV=development

# Supabase Credentials
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-supabase-service-role-or-anon-key

# JWT Secret
ACCESS_KEYS=kasir_pos_super_secret_access_key_2026
REFRESH_KEYS=kasir_pos_super_secret_refresh_key_2026

# Midtrans Payment Gateway
MIDTRANS_IS_PRODUCTION=false
MIDTRANS_SERVER_KEY=SB-Mid-server-your-key
MIDTRANS_CLIENT_KEY=SB-Mid-client-your-key
```

### 3. Migrasi Database ke Supabase
Buka **Supabase Dashboard** -> Masuk ke menu **SQL Editor** -> Jalankan seluruh script query dari file [database/schema.sql](database/schema.sql).

### 4. Menjalankan Server
```bash
# Mode Produksi
npm start

# Mode Pengembangan (Nodemon Hot Reload)
npm run dev
```

---

## 📡 Daftar Endpoint API Utama

| Modul | Method | Endpoint | Deskripsi |
| :--- | :--- | :--- | :--- |
| **Sistem** | `GET` | `/api/health` | Status dan waktu server |
| **Auth** | `POST` | `/api/auth/register` | Pendaftaran toko & akun owner |
| | `POST` | `/api/auth/login` | Login user & dapatkan token JWT |
| | `GET` | `/api/auth/profile` | Profil user aktif |
| | `POST` | `/api/auth/users` | Tambah kasir/staf dengan hak akses |
| **Langganan** | `GET` | `/api/subscriptions/plans` | Daftar paket langganan |
| | `GET` | `/api/subscriptions/status` | Status langganan toko |
| | `POST` | `/api/subscriptions/checkout` | Buat transaksi bayar Midtrans Snap |
| | `POST` | `/api/subscriptions/webhook/midtrans` | Webhook aktivasi otomatis Midtrans |
| **Lisensi** | `POST` | `/api/licenses/activate` | Aktivasi perangkat HP dengan License Key |
| | `GET` | `/api/licenses/verify` | Cek validitas perangkat offline/online |
| | `POST` | `/api/licenses/transfer` | Pindahkan aktivasi lisensi ke HP baru |
| **Produk** | `GET` | `/api/products` | Ambil data produk (Paging & Search) |
| | `POST` | `/api/products` | Tambah produk, varian, satuan & grosir |
| | `POST` | `/api/products/stock/adjust` | Opname / Penyesuaian stok |
| | `GET` | `/api/products/stock/expiring-batches` | Peringatan produk mendekati kadaluarsa |
| **Promo** | `GET` | `/api/promos` | Daftar promosi aktif |
| | `POST` | `/api/promos` | Buat promo (Tebus Murah, Beli X Gratis Y) |
| **Transaksi POS** | `POST` | `/api/transactions` | Simpan transaksi checkout kasir |
| | `GET` | `/api/transactions` | Riwayat transaksi penjualan |
| | `GET` | `/api/transactions/detail/:id` | Detail & format cetak struk ESC/POS |
| | `POST` | `/api/transactions/refund/:id` | Refund transaksi & restok otomatis |
| **Shift Kasir** | `GET` | `/api/shifts/current` | Cek status shift kasir aktif |
| | `POST` | `/api/shifts/open` | Buka shift dengan kas awal |
| | `POST` | `/api/shifts/close` | Tutup shift & rekonsiliasi kas laci |
| | `POST` | `/api/shifts/expenses` | Catat pengeluaran kasir |
| **Pre-Order** | `POST` | `/api/preorders` | Buat pesanan PO & DP |
| | `PATCH` | `/api/preorders/:id/status` | Update progres dan pelunasan PO |
| **Konsinyasi** | `POST` | `/api/consignments` | Terima barang titip-jual supplier |
| | `POST` | `/api/consignments/:id/settle` | Hitung settlement bagi hasil & komisi |
| **Pelanggan** | `GET` | `/api/customers` | Database pelanggan |
| | `GET` | `/api/customers/rfm` | Hasil analisis segmentasi RFM |
| | `POST` | `/api/customers/debts/pay` | Catat pembayaran piutang pelanggan |
| **Laporan** | `GET` | `/api/reports/dashboard` | Ringkasan Eksekutif 8 KPI |
| | `GET` | `/api/reports/sales` | Laporan penjualan lengkap |
| | `GET` | `/api/reports/products` | Top 10 Best & Worst Performers |
| | `GET` | `/api/reports/profit-loss` | Laporan Laba Rugi (P&L) |
| **Offline Sync** | `GET` | `/api/sync/pull` | Download master data untuk SQLite HP |
| | `POST` | `/api/sync/push-transactions` | Sinkronisasi transaksi offline ke Cloud |
| | `POST` | `/api/sync/backup` | Upload file backup SQLite HP ke Cloud |
| | `GET` | `/api/sync/backup/latest` | Download backup terbaru untuk Restore HP |
