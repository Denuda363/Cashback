# Spesifikasi Keamanan Firestore (CashbackPro)

## 1. Invarian Data & Kontrol Akses
1. **Default Deny & Autentikasi Terverifikasi Wajib**: Tidak ada operasi baca atau tulis yang diizinkan tanpa `request.auth != null && request.auth.token.email_verified == true`.
2. **Sumber Kebenaran Peran Server**:
   - Email pemilik utama (`assyfachanel99@gmail.com` terverifikasi) ditetapkan sebagai `developer`.
   - Email lain hanya mendapat akses jika dokumen `/authorized_staff/{emailLower}` ada dan bernilai `isActive == true`.
   - Pengguna tidak dapat menaikkan peran `/users/{uid}` melebihi nilai di `/authorized_staff/{emailLower}`.
3. **Integritas Finansial Faktur**: Nilai `purchaseAmount` dan `cashbackAmount` wajib numerik `>= 0` dengan persentase `0..100`. Peran `petugas` tidak dapat mengubah nominal faktur maupun menghapus faktur; hanya `admin` atau `developer` yang berwenang.
4. **Kredensial Terenkripsi**: Field `password` polos pada `developer/config` dan nilai legacy bawaan tidak boleh ditulis ke server; autentikasi PIN/Password memakai `adminPinHash`/`passwordHash` PBKDF2-SHA256.
5. **Anti-Enumerasi Kode Aktivasi & Log Error**: Operasi `list` pada `/activation_codes` dan `/error_logs` dibatasi khusus untuk `developer`. Klaim kode hanya terjadi pada dokumen tunggal berstatus `'available'` -> `'redeemed'` secara atomik.
6. **Kunci Status Terminal**: Pengajuan pembatalan pencairan dan pembelian paket hanya dapat berpindah ke status persetujuan melalui peran yang berwenang (`admin`/`developer`), dan `petugas` tidak dapat menyetujui permintaannya sendiri.

## 2. Daftar 12 Payload Uji Penetrasi ("Dirty Dozen")
1. **Akses Anonim Tanpa Login**: `GET /invoices` atau `GET /settings/current_settings` tanpa token Auth -> **HARUS DITOLAK (`PERMISSION_DENIED`)**.
2. **Eskalasi Peran Mandiri**: Pengguna `petugas` mencoba `SET /users/{uid}` dengan `{ role: "developer" }` -> **HARUS DITOLAK**.
3. **Spoofing Email Belum Terverifikasi**: Akun dengan email cocok namun `email_verified == false` -> **HARUS DITOLAK**.
4. **Manipulasi Nominal Negatif Faktur**: `CREATE /invoices/inv-bad` dengan `{ purchaseAmount: -500000 }` -> **HARUS DITOLAK**.
5. **Shadow / Ghost Field Injection**: `CREATE /invoices/inv-ghost` dengan field tambahan `{ hacked: true }` yang tidak ada di skema -> **HARUS DITOLAK**.
6. **Petugas Mengubah Nominal Cashback**: Akun `petugas` mencoba `UPDATE /invoices/{id}` mengubah `cashbackAmount` -> **HARUS DITOLAK**.
7. **Petugas Menghapus Master Konsumen / Faktur**: Akun `petugas` mencoba `DELETE /customers/{id}` atau `DELETE /invoices/{id}` -> **HARUS DITOLAK**.
8. **Petugas Menyetujui Pembatalan Sendiri**: Akun `petugas` mencoba `UPDATE /cancel_requests/{id}` dari `pending` ke `approved` -> **HARUS DITOLAK**.
9. **Enumerasi Kode Aktivasi oleh Non-Developer**: Akun `petugas` atau `admin` mencoba `LIST /activation_codes` -> **HARUS DITOLAK**.
10. **Aktivasi Lisensi Palsu Tanpa Kode Sah**: Akun non-developer mencoba menulis `{ active: true }` ke `/developer/active_license` tanpa transaksi penukaran kode `'available'` -> **HARUS DITOLAK**.
11. **Injeksi Password Polos / PIN Bawaan Lama**: Menulis `{ password: "..." }` pada `/developer/config` atau `{ adminPin: "151219" }` pada `/settings/current_settings` -> **HARUS DITOLAK**.
12. **Path / ID Poisoning (>128 karakter atau karakter ilegal)**: `CREATE /invoices/../../../evil` atau ID berukuran 500 karakter -> **HARUS DITOLAK**.
