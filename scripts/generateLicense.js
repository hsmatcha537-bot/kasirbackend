#!/usr/bin/env node
/**
 * CLI Tool Generator Lisensi POS Kasir Manual
 * Gunakan skrip ini saat ada pembeli baru yang membayar aplikasi POS Anda.
 * 
 * Penggunaan:
 *   node scripts/generateLicense.js
 *   node scripts/generateLicense.js --store "Nama Toko Pembeli" --email "owner@toko.com" --name "Pak Budi"
 */

const path = require('path');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

// Load database backend
const db = require('../src/config/database');

function generateLicenseCode() {
  const segment = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `POS-${segment()}-${segment()}-${segment()}-${segment()}`;
}

async function run() {
  console.log('========================================================');
  console.log('🔑 GENERATOR LISENSI APLIKASI KASIR POS (MANUAL SAAS)');
  console.log('========================================================\n');

  const args = process.argv.slice(2);
  let storeName = 'Toko Pembeli Baru';
  let ownerEmail = '';
  let ownerName = 'Pemilik Toko';
  let phone = '081234567890';
  let tempPassword = 'Kasir' + Math.floor(1000 + Math.random() * 9000) + '!';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--store' && args[i + 1]) storeName = args[i + 1];
    if (args[i] === '--email' && args[i + 1]) ownerEmail = args[i + 1];
    if (args[i] === '--name' && args[i + 1]) ownerName = args[i + 1];
    if (args[i] === '--phone' && args[i + 1]) phone = args[i + 1];
  }

  if (!ownerEmail) {
    const slug = storeName.toLowerCase().replace(/[^a-z0-9]/g, '');
    ownerEmail = `owner@${slug || 'pos'}.com`;
  }

  // 1. Periksa apakah toko sudah ada atau buat toko baru
  let store = db.prepare('SELECT * FROM stores WHERE name = ?').get(storeName);
  if (!store) {
    const storeId = uuidv4();
    db.prepare(`
      INSERT INTO stores (id, name, business_mode, subscription_status)
      VALUES (?, ?, ?, ?)
    `).run(storeId, storeName, 'retail_grosir', 'active');
    store = db.prepare('SELECT * FROM stores WHERE id = ?').get(storeId);
    console.log(`[+] Toko baru didaftarkan: "${store.name}" (ID: ${store.id})`);
  } else {
    console.log(`[*] Toko terdaftar ditemukan: "${store.name}" (ID: ${store.id})`);
  }

  // 2. Periksa akun user owner
  let user = db.prepare('SELECT * FROM users WHERE email = ?').get(ownerEmail);
  if (!user) {
    const userId = uuidv4();
    const hashedPassword = await bcrypt.hash(tempPassword, 10);
    db.prepare(`
      INSERT INTO users (id, store_id, name, email, password, phone, role)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(userId, store.id, ownerName, ownerEmail, hashedPassword, phone, 'owner');
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    console.log(`[+] Akun Login dibuat untuk: ${user.email}`);
  }

  // 3. Generate License Key Baru
  const licenseKey = generateLicenseCode();
  const licenseId = uuidv4();

  db.prepare(`
    INSERT INTO device_licenses (id, store_id, license_key, is_active)
    VALUES (?, ?, ?, 1)
  `).run(licenseId, store.id, licenseKey);

  console.log('\n========================================================');
  console.log('✅ LISENSI BERHASIL DIGENERATE! SALIN INFORMASI BERIKUT KE PEMBELI:');
  console.log('========================================================');
  console.log(`Halo ${ownerName}, terima kasih telah membeli Lisensi Kasir POS!`);
  console.log('Berikut rincian aktivasi akun aplikasi kasir Anda:');
  console.log('--------------------------------------------------------');
  console.log(`🏪 Nama Toko   : ${store.name}`);
  console.log(`🔑 License Key : ${licenseKey}`);
  console.log(`📧 Email Login : ${user.email}`);
  console.log(`🔒 Password    : ${tempPassword}`);
  console.log('--------------------------------------------------------');
  console.log('📱 Petunjuk Penggunaan untuk Pembeli:');
  console.log('1. Buka aplikasi Kasir POS di HP Android.');
  console.log('2. Pada layar "Aktivasi Lisensi", masukkan License Key di atas.');
  console.log('3. Tekan "Aktivasi Perangkat".');
  console.log('4. Masuk dengan Email & Password di atas.');
  console.log('========================================================\n');
}

run().catch((err) => {
  console.error('Error generating license:', err);
  process.exit(1);
});
