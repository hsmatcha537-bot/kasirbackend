const db = require("./database");
const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");

function initDatabase() {
  console.log("🔄 Menginisialisasi Database SQLite Lokal...");

  // 1. STORES
  db.exec(`
    CREATE TABLE IF NOT EXISTS stores (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner_name TEXT,
      phone TEXT,
      address TEXT,
      business_mode TEXT DEFAULT 'retail',
      logo_url TEXT,
      receipt_header TEXT,
      receipt_footer TEXT,
      tax_percentage REAL DEFAULT 0.00,
      service_charge_percentage REAL DEFAULT 0.00,
      currency_code TEXT DEFAULT 'IDR',
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 2. USERS
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'cashier',
      pin_code TEXT,
      permissions TEXT DEFAULT '{}',
      is_active INTEGER DEFAULT 1,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 3. SUBSCRIPTION PLANS
  db.exec(`
    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      billing_cycle TEXT DEFAULT 'monthly',
      price REAL NOT NULL,
      max_devices INTEGER DEFAULT 1,
      max_products INTEGER DEFAULT 500,
      features TEXT DEFAULT '[]',
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 4. SUBSCRIPTIONS
  db.exec(`
    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      plan_id TEXT REFERENCES subscription_plans(id),
      status TEXT DEFAULT 'active',
      start_date TEXT,
      end_date TEXT,
      auto_renew INTEGER DEFAULT 0,
      payment_order_id TEXT,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 5. DEVICE LICENSES
  db.exec(`
    CREATE TABLE IF NOT EXISTS device_licenses (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      license_key TEXT UNIQUE NOT NULL,
      device_id TEXT,
      device_name TEXT,
      device_model TEXT,
      buyer_name TEXT,
      buyer_phone TEXT,
      buyer_email TEXT,
      buyer_initial_password TEXT,
      shopee_order_id TEXT,
      plan_type TEXT DEFAULT 'enterprise_lifetime',
      expires_at TEXT,
      notes TEXT,
      is_active INTEGER DEFAULT 1,
      activated_at TEXT,
      last_sync_at TEXT,
      deactivation_count INTEGER DEFAULT 0,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Ensure Shopee & Buyer Vendor columns exist on existing SQLite databases
  try {
    const licCols = db.prepare("PRAGMA table_info(device_licenses)").all().map((c) => c.name);
    if (!licCols.includes("buyer_name")) db.exec("ALTER TABLE device_licenses ADD COLUMN buyer_name TEXT;");
    if (!licCols.includes("buyer_phone")) db.exec("ALTER TABLE device_licenses ADD COLUMN buyer_phone TEXT;");
    if (!licCols.includes("buyer_email")) db.exec("ALTER TABLE device_licenses ADD COLUMN buyer_email TEXT;");
    if (!licCols.includes("buyer_initial_password")) db.exec("ALTER TABLE device_licenses ADD COLUMN buyer_initial_password TEXT;");
    if (!licCols.includes("shopee_order_id")) db.exec("ALTER TABLE device_licenses ADD COLUMN shopee_order_id TEXT;");
    if (!licCols.includes("plan_type")) db.exec("ALTER TABLE device_licenses ADD COLUMN plan_type TEXT DEFAULT 'enterprise_lifetime';");
    if (!licCols.includes("expires_at")) db.exec("ALTER TABLE device_licenses ADD COLUMN expires_at TEXT;");
    if (!licCols.includes("notes")) db.exec("ALTER TABLE device_licenses ADD COLUMN notes TEXT;");
  } catch (err) {
    console.error("Migration device_licenses error:", err.message);
  }

  // 6. PAYMENT TRANSACTIONS
  db.exec(`
    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      order_id TEXT UNIQUE NOT NULL,
      amount REAL NOT NULL,
      payment_type TEXT,
      transaction_status TEXT DEFAULT 'pending',
      snap_token TEXT,
      payment_url TEXT,
      payload TEXT DEFAULT '{}',
      paid_at TEXT,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 7. CATEGORIES
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      icon TEXT,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 8. PRODUCTS
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      barcode TEXT,
      sku TEXT,
      description TEXT,
      image_url TEXT,
      unit TEXT DEFAULT 'pcs',
      allow_decimal INTEGER DEFAULT 0,
      track_stock INTEGER DEFAULT 1,
      min_stock_alert REAL DEFAULT 5.00,
      is_active INTEGER DEFAULT 1,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 9. PRODUCT VARIANTS
  db.exec(`
    CREATE TABLE IF NOT EXISTS product_variants (
      id TEXT PRIMARY KEY,
      product_id TEXT REFERENCES products(id) ON DELETE CASCADE,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sku TEXT,
      barcode TEXT,
      purchase_price REAL DEFAULT 0.00,
      selling_price REAL NOT NULL DEFAULT 0.00,
      stock REAL DEFAULT 0.00,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 10. PRODUCT UNITS (MULTI-SATUAN)
  db.exec(`
    CREATE TABLE IF NOT EXISTS product_units (
      id TEXT PRIMARY KEY,
      product_id TEXT REFERENCES products(id) ON DELETE CASCADE,
      unit_name TEXT NOT NULL,
      conversion_rate REAL NOT NULL DEFAULT 1.00,
      selling_price REAL NOT NULL,
      barcode TEXT
    );
  `);

  // 11. PRICE TIERS (GROSIR BERTINGKAT)
  db.exec(`
    CREATE TABLE IF NOT EXISTS product_price_tiers (
      id TEXT PRIMARY KEY,
      product_id TEXT REFERENCES products(id) ON DELETE CASCADE,
      variant_id TEXT REFERENCES product_variants(id) ON DELETE CASCADE,
      min_qty REAL NOT NULL,
      price REAL NOT NULL
    );
  `);

  // 12. PRODUCT BATCHES & EXPIRED DATE
  db.exec(`
    CREATE TABLE IF NOT EXISTS product_batches (
      id TEXT PRIMARY KEY,
      product_id TEXT REFERENCES products(id) ON DELETE CASCADE,
      variant_id TEXT REFERENCES product_variants(id) ON DELETE CASCADE,
      batch_number TEXT NOT NULL,
      expired_date TEXT NOT NULL,
      cost_price REAL DEFAULT 0.00,
      initial_qty REAL NOT NULL,
      current_qty REAL NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 13. SERIAL NUMBERS
  db.exec(`
    CREATE TABLE IF NOT EXISTS product_serials (
      id TEXT PRIMARY KEY,
      product_id TEXT REFERENCES products(id) ON DELETE CASCADE,
      variant_id TEXT REFERENCES product_variants(id) ON DELETE CASCADE,
      serial_number TEXT NOT NULL,
      status TEXT DEFAULT 'available',
      transaction_id TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 14. STOCK MUTATIONS
  db.exec(`
    CREATE TABLE IF NOT EXISTS stock_mutations (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE CASCADE,
      variant_id TEXT REFERENCES product_variants(id) ON DELETE SET NULL,
      batch_id TEXT REFERENCES product_batches(id) ON DELETE SET NULL,
      type TEXT NOT NULL,
      qty REAL NOT NULL,
      previous_stock REAL NOT NULL,
      current_stock REAL NOT NULL,
      reference_id TEXT,
      notes TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 15. CUSTOMERS
  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      address TEXT,
      total_spent REAL DEFAULT 0.00,
      total_transactions INTEGER DEFAULT 0,
      last_visit_at TEXT,
      credit_balance REAL DEFAULT 0.00,
      credit_limit REAL DEFAULT 0.00,
      rfm_segment TEXT DEFAULT 'Potential',
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 16. CUSTOMER DEBTS & PAYMENTS (PIUTANG)
  db.exec(`
    CREATE TABLE IF NOT EXISTS customer_debts (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      customer_id TEXT REFERENCES customers(id) ON DELETE CASCADE,
      transaction_id TEXT,
      total_debt REAL NOT NULL,
      remaining_debt REAL NOT NULL,
      due_date TEXT,
      status TEXT DEFAULT 'unpaid',
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS debt_payments (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      debt_id TEXT REFERENCES customer_debts(id) ON DELETE CASCADE,
      customer_id TEXT REFERENCES customers(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      payment_method TEXT DEFAULT 'tunai',
      notes TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 17. PROMOTIONS
  db.exec(`
    CREATE TABLE IF NOT EXISTS promotions (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      promo_type TEXT NOT NULL,
      rules TEXT DEFAULT '{}',
      min_purchase REAL DEFAULT 0.00,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER DEFAULT 1,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 18. PRE-ORDERS
  db.exec(`
    CREATE TABLE IF NOT EXISTS pre_orders (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      po_number TEXT UNIQUE NOT NULL,
      pickup_date TEXT NOT NULL,
      items TEXT DEFAULT '[]',
      subtotal REAL DEFAULT 0.00,
      discount REAL DEFAULT 0.00,
      tax REAL DEFAULT 0.00,
      total_amount REAL DEFAULT 0.00,
      down_payment REAL DEFAULT 0.00,
      remaining_amount REAL DEFAULT 0.00,
      payment_status TEXT DEFAULT 'unpaid',
      fulfillment_status TEXT DEFAULT 'pending',
      notes TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 19. SUPPLIERS & PURCHASE ORDERS
  db.exec(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      contact_person TEXT,
      phone TEXT,
      email TEXT,
      address TEXT,
      bank_details TEXT,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
      po_number TEXT UNIQUE NOT NULL,
      total_amount REAL DEFAULT 0.00,
      status TEXT DEFAULT 'ordered',
      payment_status TEXT DEFAULT 'unpaid',
      items TEXT DEFAULT '[]',
      ordered_date TEXT,
      received_date TEXT,
      notes TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 20. CONSIGNMENTS (KONSINYASI)
  db.exec(`
    CREATE TABLE IF NOT EXISTS consignments (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      supplier_id TEXT REFERENCES suppliers(id) ON DELETE CASCADE,
      consignment_number TEXT UNIQUE NOT NULL,
      start_date TEXT,
      end_date TEXT,
      status TEXT DEFAULT 'active',
      notes TEXT,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS consignment_items (
      id TEXT PRIMARY KEY,
      consignment_id TEXT REFERENCES consignments(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE CASCADE,
      variant_id TEXT REFERENCES product_variants(id) ON DELETE SET NULL,
      initial_qty REAL NOT NULL,
      sold_qty REAL DEFAULT 0.00,
      returned_qty REAL DEFAULT 0.00,
      remaining_qty REAL NOT NULL,
      commission_type TEXT DEFAULT 'percentage',
      commission_rate REAL DEFAULT 0.00,
      unit_cost REAL NOT NULL,
      unit_price REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS consignment_settlements (
      id TEXT PRIMARY KEY,
      consignment_id TEXT REFERENCES consignments(id) ON DELETE CASCADE,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      total_sold_amount REAL NOT NULL,
      store_commission REAL NOT NULL,
      supplier_payout REAL NOT NULL,
      settlement_date TEXT,
      payment_status TEXT DEFAULT 'paid',
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 21. CASHIER SHIFTS & EXPENSES
  db.exec(`
    CREATE TABLE IF NOT EXISTS cashier_shifts (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      device_id TEXT,
      opening_cash REAL DEFAULT 0.00,
      closing_cash REAL,
      expected_cash REAL,
      cash_difference REAL,
      total_sales_cash REAL DEFAULT 0.00,
      total_sales_non_cash REAL DEFAULT 0.00,
      total_refunds REAL DEFAULT 0.00,
      total_expenses REAL DEFAULT 0.00,
      status TEXT DEFAULT 'open',
      opened_at TEXT DEFAULT (datetime('now')),
      closed_at TEXT,
      notes TEXT,
      is_synced INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS expense_categories (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      shift_id TEXT REFERENCES cashier_shifts(id) ON DELETE SET NULL,
      category_id TEXT REFERENCES expense_categories(id) ON DELETE SET NULL,
      amount REAL NOT NULL,
      payment_method TEXT DEFAULT 'kas_laci',
      receipt_image_url TEXT,
      notes TEXT,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      expense_date TEXT DEFAULT (date('now')),
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 22. TRANSACTIONS (POS SALES)
  db.exec(`
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      store_id TEXT REFERENCES stores(id) ON DELETE CASCADE,
      shift_id TEXT REFERENCES cashier_shifts(id) ON DELETE SET NULL,
      invoice_number TEXT UNIQUE NOT NULL,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      device_id TEXT,
      items TEXT DEFAULT '[]',
      subtotal REAL DEFAULT 0.00,
      discount_type TEXT DEFAULT 'nominal',
      discount_value REAL DEFAULT 0.00,
      total_discount REAL DEFAULT 0.00,
      tax_amount REAL DEFAULT 0.00,
      service_charge REAL DEFAULT 0.00,
      shipping_cost REAL DEFAULT 0.00,
      grand_total REAL DEFAULT 0.00,
      payment_method TEXT DEFAULT 'tunai',
      payment_details TEXT DEFAULT '{}',
      paid_amount REAL DEFAULT 0.00,
      change_amount REAL DEFAULT 0.00,
      status TEXT DEFAULT 'completed',
      notes TEXT,
      is_synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // 23. SYNC LOGS & BACKUPS
  db.exec(`
    CREATE TABLE IF NOT EXISTS sync_logs (
      id TEXT PRIMARY KEY,
      store_id TEXT,
      device_id TEXT,
      sync_type TEXT,
      payload TEXT,
      status TEXT DEFAULT 'success',
      synced_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS backups (
      id TEXT PRIMARY KEY,
      store_id TEXT,
      backup_filename TEXT NOT NULL,
      backup_size INTEGER,
      file_url TEXT NOT NULL,
      checksum TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // SEED INITIAL SUBSCRIPTION PLANS
  const planCheck = db.prepare("SELECT count(*) as count FROM subscription_plans").get();
  if (planCheck.count === 0) {
    console.log("🌱 Seeding Paket Langganan Standar...");
    const insertPlan = db.prepare(`
      INSERT INTO subscription_plans (id, name, code, billing_cycle, price, max_devices, max_products, features)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertPlan.run(
      uuidv4(),
      "Paket UMKM Bulanan",
      "starter_monthly",
      "monthly",
      49000,
      1,
      1000,
      JSON.stringify(["1 HP Kasir", "1000 Produk", "Laporan Standar", "Backup Otomatis"])
    );

    insertPlan.run(
      uuidv4(),
      "Paket Bisnis Tahunan",
      "pro_yearly",
      "yearly",
      399000,
      3,
      10000,
      JSON.stringify(["3 HP Kasir Sync", "10000 Produk", "Multi Satuan & Grosir", "Konsinyasi & PO", "Laporan Lengkap 20+ KPI", "Backup Cloud"])
    );

    insertPlan.run(
      uuidv4(),
      "Lifetime Sekali Beli",
      "enterprise_lifetime",
      "lifetime",
      799000,
      5,
      999999,
      JSON.stringify(["5 HP Kasir Multi-Sync", "Produk Tanpa Batas", "Semua Mode Retail/Grosir/Resto", "Aktivasi Pindah HP", "Lifetime Update"])
    );
  }

  // SEED DEFAULT STORE & OWNER ACCOUNT IF EMPTY
  const storeCheck = db.prepare("SELECT count(*) as count FROM stores").get();
  if (storeCheck.count === 0) {
    console.log("🌱 Seeding Akun Owner & Toko Demo...");
    const storeId = uuidv4();
    const userId = uuidv4();

    db.prepare(`
      INSERT INTO stores (id, name, owner_name, phone, address, business_mode, receipt_header, receipt_footer)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      storeId,
      "Toko Berkah Sejahtera",
      "Ahmad Dani",
      "081234567890",
      "Jl. Raya Pasar Induk No. 88, Jakarta",
      "retail_grosir",
      "SELAMAT DATANG DI TOKO BERKAH\nMurah, Lengkap, dan Terpercaya",
      "Terima kasih atas kunjungan Anda!\nBarang yang dibeli tidak dapat ditukar."
    );

    const salt = bcrypt.genSaltSync(10);
    const hashedPassword = bcrypt.hashSync("Password123!", salt);

    db.prepare(`
      INSERT INTO users (id, store_id, name, email, password, role, permissions, pin_code)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      storeId,
      "Ahmad Dani",
      "owner@tokoberkah.com",
      hashedPassword,
      "owner",
      JSON.stringify({ all: true }),
      "123456"
    );

    // Initial Category & Product Sample
    const catId = uuidv4();
    db.prepare(`INSERT INTO categories (id, store_id, name, icon) VALUES (?, ?, ?, ?)`).run(
      catId,
      storeId,
      "Sembako & Bahan Pokok",
      "shopping-bag"
    );

    const prodId = uuidv4();
    db.prepare(`
      INSERT INTO products (id, store_id, category_id, name, barcode, sku, unit, track_stock, min_stock_alert)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      prodId,
      storeId,
      catId,
      "Minyak Goreng Sawit 2L",
      "8991234567890",
      "MYK-SWT-2L",
      "pouch",
      1,
      10
    );

    const variantId = uuidv4();
    db.prepare(`
      INSERT INTO product_variants (id, product_id, store_id, name, barcode, purchase_price, selling_price, stock)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      variantId,
      prodId,
      storeId,
      "Pouch 2 Liter",
      "8991234567890",
      30000,
      34000,
      50
    );

    // Give default active lifetime license for testing
    const licenseKey = "POS-DEMO-2026-OKAY-TEST";
    db.prepare(`
      INSERT INTO device_licenses (id, store_id, license_key, is_active)
      VALUES (?, ?, ?, 1)
    `).run(uuidv4(), storeId, licenseKey);
  }

  console.log("✅ Database SQLite Lokal Siap Digunakan!");
}

module.exports = { initDatabase };

// If executed directly: node src/config/initDb.js
if (require.main === module) {
  initDatabase();
}
