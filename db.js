try {
  process.loadEnvFile?.();
} catch {}

import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '',
  multipleStatements: false,
};

const DB_NAME = process.env.DB_NAME || 'antrean_rs';

export async function initDatabase() {
  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);
    console.log(`[MySQL] Connected to server. Ensuring database '${DB_NAME}' exists...`);
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    await connection.end();

    const pool = mysql.createPool({
      host: dbConfig.host,
      user: dbConfig.user,
      password: dbConfig.password,
      database: DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      dateStrings: true,
      timezone: '+07:00',
      multipleStatements: false
    });

    const schemaSql = `
      CREATE TABLE IF NOT EXISTS hospitals (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        tagline VARCHAR(255),
        running_text TEXT,
        logo LONGTEXT,
        print_settings LONGTEXT,
        bed_settings LONGTEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS videos (
        id VARCHAR(50) PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        url LONGTEXT NOT NULL,
        duration INT DEFAULT 0,
        sort_order INT DEFAULT 0,
        volume INT DEFAULT 100
      );

      CREATE TABLE IF NOT EXISTS info_slides (
        id VARCHAR(50) PRIMARY KEY,
        tag VARCHAR(100),
        icon VARCHAR(50),
        title VARCHAR(255) NOT NULL,
        subtitle VARCHAR(255),
        description TEXT,
        sort_order INT DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS clinics (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        prefix VARCHAR(10) NOT NULL,
        quota INT DEFAULT 50,
        active TINYINT(1) DEFAULT 1,
        description TEXT,
        sort_order INT DEFAULT 0,
        schedule_days VARCHAR(255) DEFAULT 'Senin,Selasa,Rabu,Kamis,Jumat,Sabtu,Minggu',
        counter_name VARCHAR(100) DEFAULT NULL
      );

      CREATE TABLE IF NOT EXISTS counters (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        clinic_id VARCHAR(50),
        FOREIGN KEY (clinic_id) REFERENCES clinics(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(50) PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        name VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL,
        assigned_clinic_id VARCHAR(50) DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS tickets (
        id VARCHAR(100) PRIMARY KEY,
        ticket_number VARCHAR(50) NOT NULL,
        sequence INT NOT NULL,
        clinic_id VARCHAR(50) NOT NULL,
        clinic_name VARCHAR(255),
        prefix VARCHAR(10),
        patient_name VARCHAR(255) DEFAULT 'Pasien Umum',
        nik VARCHAR(50) DEFAULT '-',
        norm VARCHAR(50) DEFAULT '-',
        phone VARCHAR(50) DEFAULT '-',
        patient_type VARCHAR(50) DEFAULT 'BPJS',
        date DATE NOT NULL,
        status ENUM('WAITING', 'CALLED', 'SERVING', 'COMPLETED', 'SKIPPED') DEFAULT 'WAITING',
        created_at DATETIME NOT NULL,
        called_at DATETIME DEFAULT NULL,
        completed_at DATETIME DEFAULT NULL,
        counter_id VARCHAR(50) DEFAULT NULL,
        counter_name VARCHAR(255) DEFAULT NULL,
        officer_name VARCHAR(255) DEFAULT NULL,
        archived TINYINT(1) DEFAULT 0,
        archived_at DATETIME DEFAULT NULL,
        INDEX idx_date_clinic (date, clinic_id)
      );

      CREATE TABLE IF NOT EXISTS beds (
        id VARCHAR(50) PRIMARY KEY,
        room_name VARCHAR(255) NOT NULL,
        bed_class VARCHAR(100) NOT NULL,
        total INT DEFAULT 0,
        occupied INT DEFAULT 0,
        available INT DEFAULT 0,
        gender VARCHAR(50) DEFAULT 'Semua',
        sort_order INT DEFAULT 0,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      );
    `;

    const statements = schemaSql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0);

    for (const stmt of statements) {
      await pool.query(stmt);
    }

    // Auto-migrate missing columns if table already existed
    try {
      await pool.query('ALTER TABLE hospitals ADD COLUMN logo LONGTEXT DEFAULT NULL');
    } catch {
      // Column already exists
    }
    try {
      await pool.query('ALTER TABLE hospitals ADD COLUMN print_settings LONGTEXT DEFAULT NULL');
    } catch {}
    try {
      await pool.query('ALTER TABLE hospitals MODIFY COLUMN print_settings LONGTEXT DEFAULT NULL');
    } catch {}
    try {
      await pool.query('ALTER TABLE videos MODIFY COLUMN url LONGTEXT NOT NULL');
    } catch {
      // Column modification ignored if already LONGTEXT
    }

    // Auto-migrate clinics new columns (sort_order, schedule_days)
    try {
      await pool.query('ALTER TABLE clinics ADD COLUMN sort_order INT DEFAULT 0');
    } catch {}
    try {
      await pool.query("ALTER TABLE clinics ADD COLUMN schedule_days VARCHAR(255) DEFAULT 'Senin,Selasa,Rabu,Kamis,Jumat,Sabtu,Minggu'");
    } catch {}
    try {
      await pool.query('ALTER TABLE clinics ADD COLUMN counter_name VARCHAR(100) DEFAULT NULL');
    } catch {}
    try {
      // Auto-assign default counter_name (Loket 1, Loket 2, etc.) for existing clinics without one
      const [rows] = await pool.query("SELECT id, sort_order FROM clinics WHERE counter_name IS NULL OR counter_name = '' ORDER BY sort_order ASC, id ASC");
      for (let idx = 0; idx < rows.length; idx++) {
        await pool.query("UPDATE clinics SET counter_name = ? WHERE id = ?", [`Loket ${idx + 1}`, rows[idx].id]);
      }
    } catch {}

    // Auto-migrate users role & assigned_clinic_id column
    try {
      await pool.query('ALTER TABLE users MODIFY COLUMN role VARCHAR(50) NOT NULL');
    } catch {}
    try {
      await pool.query('ALTER TABLE users MODIFY COLUMN assigned_clinic_id TEXT DEFAULT NULL');
    } catch {}
    try {
      await pool.query('ALTER TABLE users ADD COLUMN allowed_pages TEXT DEFAULT NULL');
    } catch {}
    try {
      await pool.query('ALTER TABLE users ADD COLUMN assigned_kiosk_clinic_ids TEXT DEFAULT NULL');
    } catch {}

    // Auto-migrate hospitals display_settings & bed_settings columns
    try {
      await pool.query('ALTER TABLE hospitals ADD COLUMN display_settings TEXT');
    } catch {}
    try {
      await pool.query('ALTER TABLE hospitals ADD COLUMN bed_settings LONGTEXT');
    } catch {}

    // Auto-migrate videos duration & sort_order & volume column
    try {
      await pool.query('ALTER TABLE videos ADD COLUMN duration INT DEFAULT 0');
    } catch {}
    try {
      await pool.query('ALTER TABLE videos ADD COLUMN sort_order INT DEFAULT 0');
    } catch {}
    try {
      await pool.query('ALTER TABLE videos ADD COLUMN volume INT DEFAULT 100');
    } catch {}

    // Migration for Patient details in tickets table
    const patientCols = [
      "ALTER TABLE tickets ADD COLUMN patient_name VARCHAR(255) DEFAULT 'Pasien Umum'",
      "ALTER TABLE tickets ADD COLUMN nik VARCHAR(50) DEFAULT '-'",
      "ALTER TABLE tickets ADD COLUMN norm VARCHAR(50) DEFAULT '-'",
      "ALTER TABLE tickets ADD COLUMN phone VARCHAR(50) DEFAULT '-'",
      "ALTER TABLE tickets ADD COLUMN patient_type VARCHAR(50) DEFAULT 'BPJS'"
    ];
    for (const sql of patientCols) {
      try {
        await pool.query(sql);
      } catch {
        // Column already exists
      }
    }

    // Seed default info_slides if table is empty
    const [slidesCount] = await pool.query('SELECT COUNT(*) as cnt FROM info_slides');
    if (slidesCount[0].cnt === 0) {
      await pool.query(
        `INSERT INTO info_slides (id, tag, icon, title, subtitle, description, sort_order) VALUES
        ('s1', 'INFORMASI LAYANAN', '🏥', 'RSUD HARAPAN SEHAT', 'Melayani Sepenuh Hati Dengan Sentuhan Kasih', 'Kami berkomitmen memberikan pelayanan kesehatan berkualitas tinggi dengan fasilitas modern dan tenaga medis profesional.', 1),
        ('s2', 'ALUR ANTREAN', '🎫', 'AMBIL TIKET ANTREAN', 'Gunakan Kiosk Mandiri di Pintu Masuk', 'Silakan ambil nomor antrean sesuai Poliklinik tujuan Anda dan perhatikan nomor panggil pada Layar Monitor ini.', 2),
        ('s3', 'EDUKASI KESEHATAN', '💡', 'JAGA POLA HIDUP SEHAT', 'Cuci Tangan & Pakai Masker', 'Selalu terapkan protokol kesehatan, cuci tangan 6 langkah, serta jaga kebersihan di area rumah sakit.', 3)`
      );
    }

    console.log('[MySQL] Schema verification completed.');

    // Seed default hospitals
    const [hospitals] = await pool.query('SELECT COUNT(*) as cnt FROM hospitals');
    if (hospitals[0].cnt === 0) {
      await pool.query(
        `INSERT INTO hospitals (name, tagline, running_text) VALUES (?, ?, ?)`,
        [
          'RSUD Harapan Sehat',
          'Layanan Kesehatan Cerdas, Cepat, dan Empati',
          'Selamat datang di RSUD Harapan Sehat. Mohon siapkan kartu identitas / BPJS Anda. Jaga ketertiban dan prokes di ruang tunggu. Informasi pendaftaran hotline: (021) 555-0199.'
        ]
      );
    }

    // Seed default videos
    const [videos] = await pool.query('SELECT COUNT(*) as cnt FROM videos');
    if (videos[0].cnt === 0) {
      await pool.query(
        `INSERT INTO videos (id, title, url) VALUES 
        ('v1', 'Profil RSUD Harapan Sehat', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'),
        ('v2', 'Edukasi Kesehatan Pasien', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4')`
      );
    }

    // Seed default clinics
    const [clinics] = await pool.query('SELECT COUNT(*) as cnt FROM clinics');
    if (clinics[0].cnt === 0) {
      await pool.query(
        `INSERT INTO clinics (id, name, prefix, quota, active, description, counter_name) VALUES
        ('c1', 'Poliklinik Umum', 'A', 50, 1, 'Pemeriksaan kesehatan umum & rujukan', 'Loket 1'),
        ('c2', 'Poliklinik Gigi & Mulut', 'B', 30, 1, 'Perawatan & konsultasi kesehatan gigi', 'Loket 2'),
        ('c3', 'Poliklinik KIA / Kebidanan', 'C', 40, 1, 'Kesehatan ibu, anak, dan imunisasi', 'Loket 3'),
        ('c4', 'Poliklinik Spesialis Anak', 'D', 25, 1, 'Dokter spesialis kesehatan anak', 'Loket 4'),
        ('c5', 'Poliklinik Penyakit Dalam', 'E', 35, 1, 'Konsultasi organ dalam & spesialis', 'Loket 5'),
        ('c6', 'Apotek & Depo Farmasi', 'F', 100, 1, 'Pengambilan resep obat & konsultasi obat', 'Loket Farmasi 1')`
      );
    }

    // Seed default counters
    const [counters] = await pool.query('SELECT COUNT(*) as cnt FROM counters');
    if (counters[0].cnt === 0) {
      await pool.query(
        `INSERT INTO counters (id, name, clinic_id) VALUES
        ('l1', 'Loket 1', 'c1'),
        ('l2', 'Loket 2', 'c2'),
        ('l3', 'Loket 3', 'c3'),
        ('l4', 'Loket 4', 'c4'),
        ('l5', 'Loket 5', 'c5'),
        ('l6', 'Loket Farmasi 1', 'c6')`
      );
    }

    // Seed default Users: Admin, Pendaftaran, Poliklinik, Farmasi
    // Password dibaca dari environment variable (.env) atau di-generate acak jika belum didefinisikan
    const defaultUsers = [
      {
        id: 'u_admin',
        username: 'admin',
        pass: process.env.INITIAL_ADMIN_PASSWORD || null,
        name: 'Super Administrator',
        role: 'ADMIN',
        clinicId: null
      },
      {
        id: 'u_pendaftaran',
        username: 'pendaftaran',
        pass: process.env.INITIAL_PENDAFTARAN_PASSWORD || null,
        name: 'Petugas Pendaftaran & Kiosk',
        role: 'PENDAFTARAN',
        clinicId: null
      },
      {
        id: 'u_poliklinik',
        username: 'poliklinik',
        pass: process.env.INITIAL_POLIKLINIK_PASSWORD || null,
        name: 'Petugas Poliklinik',
        role: 'POLIKLINIK',
        clinicId: 'c1'
      },
      {
        id: 'u_farmasi',
        username: 'farmasi',
        pass: process.env.INITIAL_FARMASI_PASSWORD || null,
        name: 'Petugas Farmasi & Apotek',
        role: 'FARMASI',
        clinicId: 'c6'
      }
    ];

    for (const u of defaultUsers) {
      const [existing] = await pool.query('SELECT id FROM users WHERE username = ?', [u.username]);
      if (existing.length === 0) {
        const rawPassword = u.pass || crypto.randomBytes(6).toString('hex');
        const passHash = await bcrypt.hash(rawPassword, 10);
        await pool.query(
          `INSERT INTO users (id, username, password, name, role, assigned_clinic_id) VALUES (?, ?, ?, ?, ?, ?)`,
          [u.id, u.username, passHash, u.name, u.role, u.clinicId]
        );
        if (!u.pass) {
          console.warn(`[Security Alert] Akun '${u.username}' dibuat dengan password acak: ${rawPassword}. Harap catat dan segera ganti di menu Admin.`);
        }
      }
    }

    // Seed default beds if table is empty
    const [bedsCount] = await pool.query('SELECT COUNT(*) as cnt FROM beds');
    if (bedsCount[0].cnt === 0) {
      const defaultBeds = [
        { id: 'b_vvip', room_name: 'Paviliun Wijayakusuma', bed_class: 'VVIP', total: 4, occupied: 2, available: 2, gender: 'Semua', sort_order: 1 },
        { id: 'b_vip', room_name: 'Paviliun Cempaka', bed_class: 'VIP', total: 8, occupied: 6, available: 2, gender: 'Semua', sort_order: 2 },
        { id: 'b_kls1', room_name: 'Ruang Melati (Lantai 2)', bed_class: 'Kelas 1', total: 14, occupied: 10, available: 4, gender: 'Semua', sort_order: 3 },
        { id: 'b_kls2', room_name: 'Ruang Anggrek (Lantai 2)', bed_class: 'Kelas 2', total: 20, occupied: 15, available: 5, gender: 'Semua', sort_order: 4 },
        { id: 'b_kls3_mwr', room_name: 'Ruang Mawar (Lantai 3)', bed_class: 'Kelas 3', total: 30, occupied: 24, available: 6, gender: 'Semua', sort_order: 5 },
        { id: 'b_kls3_pria', room_name: 'Ruang Dahlia Pria (Lantai 3)', bed_class: 'Kelas 3', total: 16, occupied: 12, available: 4, gender: 'Pria', sort_order: 6 },
        { id: 'b_kls3_wnt', room_name: 'Ruang Dahlia Wanita (Lantai 3)', bed_class: 'Kelas 3', total: 16, occupied: 13, available: 3, gender: 'Wanita', sort_order: 7 },
        { id: 'b_icu', room_name: 'Intensive Care Unit (ICU)', bed_class: 'ICU', total: 8, occupied: 6, available: 2, gender: 'Semua', sort_order: 8 },
        { id: 'b_nicu', room_name: 'Neonatal ICU (NICU / PICU)', bed_class: 'NICU/PICU', total: 6, occupied: 4, available: 2, gender: 'Semua', sort_order: 9 },
        { id: 'b_isolasi', room_name: 'Ruang Isolasi Infeksius', bed_class: 'Isolasi', total: 6, occupied: 3, available: 3, gender: 'Semua', sort_order: 10 }
      ];
      for (const b of defaultBeds) {
        await pool.query(
          `INSERT INTO beds (id, room_name, bed_class, total, occupied, available, gender, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [b.id, b.room_name, b.bed_class, b.total, b.occupied, b.available, b.gender, b.sort_order]
        );
      }
    }

    return pool;
  } catch (err) {
    console.error('[MySQL Error] Failed to initialize MySQL database:', err);
    throw err;
  }
}
