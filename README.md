# Fintel

<p align="center">
  <img src="public/icon.png" alt="Logo Fintel" width="84" height="84" style="border-radius: 16px;" />
</p>

<p align="center">
  <strong>Aplikasi pencatatan keuangan pribadi offline-first untuk Windows, dengan pengelolaan anggaran dan asisten AI lokal.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows-0F172A?style=flat" alt="Platform Windows" />
  <img src="https://img.shields.io/badge/Tauri-v2-0F172A?style=flat" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Rust-SQLite-0F172A?style=flat" alt="Rust & SQLite" />
  <img src="https://img.shields.io/badge/React-19-0F172A?style=flat" alt="React 19" />
  <img src="https://img.shields.io/badge/Local%20AI-Ollama-0F172A?style=flat" alt="Ollama" />
</p>

---

## Tentang Fintel

Fintel adalah aplikasi desktop untuk mencatat arus kas harian, mengatur anggaran per kategori, dan memantau target tabungan langsung dari komputer Anda.

Semua data tersimpan di database SQLite lokal. Tidak ada akun cloud, tidak ada langganan, dan tidak ada data yang dikirim keluar perangkat. Fitur catatan bahasa sehari-hari dan ringkasan pengeluaran juga berjalan lokal melalui [Ollama](https://ollama.ai/).

---

## Fitur Utama

### Pemisahan Akun Harian dan Akun Tabungan
- Kelola akun tunai, rekening bank, dan e-wallet dalam satu tempat.
- Pisahkan **Akun Harian** (dana yang siap dipakai belanja) dari **Akun Tabungan** agar uang tabungan tidak tercampur dengan pengeluaran rutin.
- Catat **Pindah Dana** antar akun tanpa mengacaukan total pemasukan atau pengeluaran bulanan.

### Anggaran Mingguan dan Bulanan
- Tetapkan **Jatah** pengeluaran per kategori untuk kelompok **Bulanan Tetap** dan **Keinginan**, baik per minggu maupun per bulan.
- Sisa jatah mingguan yang tidak terpakai otomatis diteruskan ke minggu berikutnya (**Sisa Periode Lalu**) setiap hari Senin.
- Gunakan **Bagi Otomatis** untuk membagi **Uang Bulanan** ke tiap kategori berdasarkan persentase sambil menyisihkan minimal 20% untuk tabungan.

### Target Tabungan Terhubung
- Hubungkan setiap **Target Tabungan** (misalnya Dana Darurat atau Liburan) ke satu **Akun Tabungan**.
- Progres tabungan dihitung langsung dari riwayat setoran dan penarikan **Pindah Dana**.

### Utang & Piutang
- Catat pinjaman yang diberikan (**Piutang**) maupun diterima (**Utang**) lengkap dengan tanggal jatuh tempo dan pengingat di Windows.
- Lunasi catatan dalam satu klik untuk sekaligus memperbarui saldo akun terkait.

### Asisten AI Lokal (Ollama)
- Catat pengeluaran atau setoran tabungan dengan kalimat biasa, seperti *"Beli kopi 25rb pakai GoPay"* atau *"Nabung 100rb buat Dana Darurat"*.
- Setiap hasil ekstraksi ditampilkan sebagai kartu konfirmasi yang bisa Anda edit sebelum disimpan.
- Dapatkan ringkasan kondisi pengeluaran bulan berjalan melalui **Saran Fintel**.

### Antarmuka Ringkas dan Dwibahasa
- Satu tombol **`+ Catat`** (atau pintasan keyboard `N` / `Ctrl+K`) untuk mencatat pengeluaran, pemasukan, dan pindah dana dari mana saja.
- Tersedia dalam **Bahasa Indonesia** dan **English**.

---

## Tampilan Aplikasi

### 1. Ringkasan
Menampilkan Total Saldo (Saldo Tersedia dan Akun Tabungan), arus kas bulan berjalan, status anggaran bulanan dan jatah mingguan, grafik arus kas, target tabungan, serta Saran Fintel.

![Ringkasan Fintel](docs/images/screenshot_dashboard.png)

---

### 2. Transaksi
Toolbar filter satu baris dengan pencarian instan, tab tipe transaksi, popover filter tanggal/kategori/akun, tombol **Kalender** untuk melihat intensitas belanja harian, dan daftar transaksi yang dikelompokkan per tanggal.

![Transaksi Fintel](docs/images/screenshot_transactions.png)

---

### 3. Anggaran
Strip ringkasan tetap di bagian atas (Uang Bulanan yang bisa langsung diubah, total alokasi, sisa untuk tabungan) diikuti daftar kategori rapat dengan progress bar tipis dan informasi sisa minggu lalu.

![Anggaran Fintel](docs/images/screenshot_budget.png)

---

### 4. Akun
Memisahkan **Akun Harian** dan **Akun Tabungan** (beserta progres Target Tabungan yang terhubung) dengan aksi cepat di setiap kartu.

![Akun Fintel](docs/images/screenshot_accounts.png)

---

### 5. Utang & Piutang
Ringkasan total piutang dan utang belum lunas, daftar prioritas jatuh tempo, tombol pelunasan cepat, serta modal tambah catatan baru.

![Utang dan Piutang Fintel](docs/images/screenshot_debts.png)

---

### 6. Asisten AI
Menampilkan status koneksi Ollama lokal, contoh kalimat siap klik, dan kartu konfirmasi sebelum transaksi atau setoran tabungan disimpan.

![Asisten AI Fintel](docs/images/screenshot_aichat.png)

---

### 7. Pengaturan
Tata letak dua kolom untuk mengatur Uang Bulanan, Pengingat Harian, Bahasa, pemilihan model Ollama lokal, dan reset data.

![Pengaturan Fintel](docs/images/screenshot_settings.png)

---

## Arsitektur & Teknologi

| Lapisan | Teknologi | Peran |
| :--- | :--- | :--- |
| Desktop Runtime | [Tauri v2](https://v2.tauri.app/) | Shell desktop ringan untuk Windows |
| Logika Finansial | [Rust](https://www.rust-lang.org/) | Perhitungan saldo, anggaran, transfer, dan validasi transaksi |
| Antarmuka | [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) | Komponen UI modular dan type-safe |
| Styling | [Tailwind CSS v4](https://tailwindcss.com/) | Sistem token desain netral dan transisi ringan |
| State Management | [Zustand](https://zustand-demo.pmnd.rs/) | Manajemen state global frontend |
| Grafik | [Recharts](https://recharts.org/) | Grafik tren arus kas harian dan bulanan |
| AI Lokal | [Ollama](https://ollama.ai/) | Ekstraksi catatan transaksi dan ringkasan pengeluaran lokal |
| Database | [Rusqlite (SQLite)](https://github.com/rusqlite/rusqlite) | Penyimpanan lokal dengan backup harian otomatis |

---

## Menjalankan Proyek

### Prasyarat
1. **Node.js** (v18 atau lebih baru) dan **npm**
2. **Rust & Cargo** (v1.75 atau lebih baru) serta Microsoft C++ Build Tools untuk Windows
3. **Ollama** *(opsional, hanya jika ingin memakai Asisten AI)*:
   - Unduh dari [ollama.ai](https://ollama.ai/)
   - Jalankan model lokal, misalnya:
     ```bash
     ollama run qwen2.5:3b
     ```

### Instalasi
```bash
git clone https://github.com/marzhendo/fintel.git
cd fintel
npm install
```

### Mode Development
```bash
npm run tauri dev
```

### Pengujian
```bash
# Menjalankan 42 unit test backend Rust
cargo test --manifest-path src-tauri/Cargo.toml

# Memverifikasi TypeScript dan bundle frontend
npm run build
```

### Build Installer Windows (`.exe` / `.msi`)
```bash
npm run tauri build
```

Hasil installer tersedia di:
- `src-tauri/target/release/bundle/nsis/`
- `src-tauri/target/release/bundle/msi/`

---

## Privasi & Penyimpanan Data

- Tidak ada telemetri, pelacakan, atau pengiriman data ke server pihak ketiga.
- Database SQLite disimpan secara lokal di `%APPDATA%\com.fintel.app\fintel.sqlite`.
- Backup otomatis dibuat di folder `backups/` setiap pergantian hari.

---

## Lisensi

Dikembangkan oleh **Marzhendo Galang S.** dan dirilis di bawah lisensi [MIT](LICENSE).
