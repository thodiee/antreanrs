# Khanza Bed API Bridge

API ringan (1 file PHP, tanpa dependency) untuk dipasang di server **SIMRS Khanza** agar ketersediaan tempat tidur bisa diakses oleh server **AntreanRS** yang berada di server terpisah.

## Cara Pasang di Server Khanza

1. Salin folder `khanza-bed-api` ke document root web server di server Khanza (misal `C:\xampp\htdocs\khanza-bed-api` atau `/var/www/html/khanza-bed-api`).
2. Salin `.env.example` menjadi `.env`, lalu sesuaikan koneksi database Khanza (`sik` atau nama DB RS Anda) dan `API_KEY`.
   - **Tips Keamanan:** Buat user MySQL khusus dengan hak akses `SELECT` saja pada tabel `kamar` dan `bangsal`.
3. Uji lewat browser atau `curl`:
   ```bash
   curl -H "X-API-Key: ganti_dengan_token_rahasia_anda" http://IP-SERVER-KHANZA/khanza-bed-api/
   ```
4. Buka **Admin Dashboard AntreanRS -> Tab Tempat Tidur -> Sumber Data: SIMRS Khanza API**, masukkan URL dan API Key tersebut, lalu klik **Tes Koneksi & Muat Data**.
5. Centang/sembunyikan ruangan yang tidak ingin ditampilkan di layar TV.
