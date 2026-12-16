-- ==========================================================
-- SKEMA DATABASE LENGKAP SUPABASE (POSTGRESQL) UNTUK APLIKASI KASIR POS
-- MODEL BERBAYAR (SUBSCRIPTION & LISENSI DEVICE) + OFFLINE-READY CLOUD BACKEND
-- ==========================================================

-- Ekstensi UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. TABEL TOKO (STORES / TENANTS)
CREATE TABLE IF NOT EXISTS stores (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    owner_name VARCHAR(100),
    phone VARCHAR(25),
    address TEXT,
    business_mode VARCHAR(30) DEFAULT 'retail' CHECK (business_mode IN ('retail', 'retail_grosir', 'resto_cafe')),
    logo_url TEXT,
    receipt_header TEXT,
    receipt_footer TEXT,
    tax_percentage NUMERIC(5,2) DEFAULT 0.00,
    service_charge_percentage NUMERIC(5,2) DEFAULT 0.00,
    currency_code VARCHAR(10) DEFAULT 'IDR',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. TABEL PENGGUNA (USERS)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(30) DEFAULT 'cashier' CHECK (role IN ('owner', 'admin', 'manager', 'cashier', 'inventory')),
    pin_code VARCHAR(10), -- Kunci aplikasi / PIN cepat kasir
    permissions JSONB DEFAULT '{}'::jsonb, -- Hak akses per menu/fitur
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. PAKET LANGGANAN (SUBSCRIPTION PLANS)
CREATE TABLE IF NOT EXISTS subscription_plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL, -- starter, pro, enterprise, lifetime
    billing_cycle VARCHAR(20) DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly', 'lifetime')),
    price NUMERIC(12,2) NOT NULL,
    max_devices INT DEFAULT 1,
    max_products INT DEFAULT 500,
    features JSONB DEFAULT '[]'::jsonb,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. LANGGANAN AKTIF TOKO (SUBSCRIPTIONS)
CREATE TABLE IF NOT EXISTS subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    plan_id UUID REFERENCES subscription_plans(id),
    status VARCHAR(30) DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'expired', 'cancelled')),
    start_date TIMESTAMPTZ,
    end_date TIMESTAMPTZ,
    auto_renew BOOLEAN DEFAULT FALSE,
    payment_order_id VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. LISENSI DEVICE (HP / TABLET AKTIVASI)
CREATE TABLE IF NOT EXISTS device_licenses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    license_key VARCHAR(100) UNIQUE NOT NULL,
    device_id VARCHAR(150), -- Hardware UUID / Android ID
    device_name VARCHAR(100),
    device_model VARCHAR(100),
    buyer_name VARCHAR(150),
    buyer_phone VARCHAR(30),
    buyer_email VARCHAR(150),
    buyer_initial_password VARCHAR(100),
    shopee_order_id VARCHAR(100),
    plan_type VARCHAR(50) DEFAULT 'enterprise_lifetime',
    expires_at TIMESTAMPTZ,
    notes TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    activated_at TIMESTAMPTZ,
    last_sync_at TIMESTAMPTZ,
    deactivation_count INT DEFAULT 0, -- Riwayat pemindahan lisensi ke HP baru
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Migrasi aman jika tabel device_licenses sudah ada sebelumnya di Supabase
ALTER TABLE device_licenses ADD COLUMN IF NOT EXISTS buyer_name VARCHAR(150);
ALTER TABLE device_licenses ADD COLUMN IF NOT EXISTS buyer_phone VARCHAR(30);
ALTER TABLE device_licenses ADD COLUMN IF NOT EXISTS buyer_email VARCHAR(150);
ALTER TABLE device_licenses ADD COLUMN IF NOT EXISTS buyer_initial_password VARCHAR(100);
ALTER TABLE device_licenses ADD COLUMN IF NOT EXISTS shopee_order_id VARCHAR(100);
ALTER TABLE device_licenses ADD COLUMN IF NOT EXISTS plan_type VARCHAR(50) DEFAULT 'enterprise_lifetime';
ALTER TABLE device_licenses ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
ALTER TABLE device_licenses ADD COLUMN IF NOT EXISTS notes TEXT;

-- 6. TRANSAKSI PEMBAYARAN MIDTRANS (PAYMENTS)
CREATE TABLE IF NOT EXISTS payment_transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    order_id VARCHAR(100) UNIQUE NOT NULL,
    amount NUMERIC(12,2) NOT NULL,
    payment_type VARCHAR(50),
    transaction_status VARCHAR(50) DEFAULT 'pending',
    snap_token TEXT,
    payment_url TEXT,
    payload JSONB DEFAULT '{}'::jsonb,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. KATEGORI PRODUK
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    icon VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. PRODUK UTAMA
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    name VARCHAR(200) NOT NULL,
    barcode VARCHAR(100),
    sku VARCHAR(100),
    description TEXT,
    image_url TEXT,
    unit VARCHAR(30) DEFAULT 'pcs',
    allow_decimal BOOLEAN DEFAULT FALSE, -- Untuk 0.5 kg, 0.1 meter
    track_stock BOOLEAN DEFAULT TRUE,
    min_stock_alert NUMERIC(10,2) DEFAULT 5.00,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. VARIAN PRODUK (UKURAN, WARNA, DLL)
CREATE TABLE IF NOT EXISTS product_variants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL, -- e.g. "XL - Merah"
    sku VARCHAR(100),
    barcode VARCHAR(100),
    purchase_price NUMERIC(12,2) DEFAULT 0.00,
    selling_price NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    stock NUMERIC(10,2) DEFAULT 0.00,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. MULTI-SATUAN PRODUK (PCS, LUSIN, DUS, KG)
CREATE TABLE IF NOT EXISTS product_units (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    unit_name VARCHAR(30) NOT NULL,
    conversion_rate NUMERIC(10,2) NOT NULL DEFAULT 1.00, -- 1 Lusin = 12 pcs
    selling_price NUMERIC(12,2) NOT NULL,
    barcode VARCHAR(100)
);

-- 11. HARGA GROSIR BERTINGKAT (PRICE TIERS)
CREATE TABLE IF NOT EXISTS product_price_tiers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    variant_id UUID REFERENCES product_variants(id) ON DELETE CASCADE,
    min_qty NUMERIC(10,2) NOT NULL,
    price NUMERIC(12,2) NOT NULL
);

-- 12. BATCH & KADALUARSA (EXPIRY DATE)
CREATE TABLE IF NOT EXISTS product_batches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    variant_id UUID REFERENCES product_variants(id) ON DELETE CASCADE,
    batch_number VARCHAR(100) NOT NULL,
    expired_date DATE NOT NULL,
    cost_price NUMERIC(12,2) DEFAULT 0.00,
    initial_qty NUMERIC(10,2) NOT NULL,
    current_qty NUMERIC(10,2) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 13. SERIAL NUMBER PRODUK
CREATE TABLE IF NOT EXISTS product_serials (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    variant_id UUID REFERENCES product_variants(id) ON DELETE CASCADE,
    serial_number VARCHAR(150) NOT NULL,
    status VARCHAR(30) DEFAULT 'available' CHECK (status IN ('available', 'sold', 'returned')),
    transaction_id UUID,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 14. MUTASI STOK / RIWAYAT KELUAR MASUK
CREATE TABLE IF NOT EXISTS stock_mutations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    variant_id UUID REFERENCES product_variants(id) ON DELETE SET NULL,
    batch_id UUID REFERENCES product_batches(id) ON DELETE SET NULL,
    type VARCHAR(30) NOT NULL CHECK (type IN ('in', 'out', 'adjustment', 'transfer', 'sale', 'return')),
    qty NUMERIC(10,2) NOT NULL,
    previous_stock NUMERIC(10,2) NOT NULL,
    current_stock NUMERIC(10,2) NOT NULL,
    reference_id VARCHAR(100),
    notes TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 15. DATABASE PELANGGAN & RFM ANALYSIS
CREATE TABLE IF NOT EXISTS customers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    phone VARCHAR(30),
    email VARCHAR(150),
    address TEXT,
    total_spent NUMERIC(14,2) DEFAULT 0.00,
    total_transactions INT DEFAULT 0,
    last_visit_at TIMESTAMPTZ,
    credit_balance NUMERIC(12,2) DEFAULT 0.00, -- Total Piutang saat ini
    credit_limit NUMERIC(12,2) DEFAULT 0.00,
    rfm_segment VARCHAR(50) DEFAULT 'Potential' CHECK (rfm_segment IN ('Champion', 'Loyal', 'Potential', 'At-Risk', 'Hibernating', 'Lost')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 16. PIUTANG & PELUNASAN PELANGGAN
CREATE TABLE IF NOT EXISTS customer_debts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
    transaction_id UUID,
    total_debt NUMERIC(12,2) NOT NULL,
    remaining_debt NUMERIC(12,2) NOT NULL,
    due_date DATE,
    status VARCHAR(30) DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'partial', 'paid')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS debt_payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    debt_id UUID REFERENCES customer_debts(id) ON DELETE CASCADE,
    customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
    amount NUMERIC(12,2) NOT NULL,
    payment_method VARCHAR(50) DEFAULT 'tunai',
    notes TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 17. PROMOSI (TEBUS MURAH, BELI X GRATIS Y, DISKON TIER)
CREATE TABLE IF NOT EXISTS promotions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    promo_type VARCHAR(50) NOT NULL CHECK (promo_type IN ('tebus_murah', 'buy_x_get_y', 'tiered_discount', 'bundle')),
    rules JSONB NOT NULL DEFAULT '{}'::jsonb,
    min_purchase NUMERIC(12,2) DEFAULT 0.00,
    start_date TIMESTAMPTZ NOT NULL,
    end_date TIMESTAMPTZ NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 18. PRE-ORDER (PO)
CREATE TABLE IF NOT EXISTS pre_orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    po_number VARCHAR(100) UNIQUE NOT NULL,
    pickup_date TIMESTAMPTZ NOT NULL,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    subtotal NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    discount NUMERIC(12,2) DEFAULT 0.00,
    tax NUMERIC(12,2) DEFAULT 0.00,
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    down_payment NUMERIC(12,2) DEFAULT 0.00,
    remaining_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(30) DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'dp', 'paid')),
    fulfillment_status VARCHAR(30) DEFAULT 'pending' CHECK (fulfillment_status IN ('pending', 'in_progress', 'ready', 'completed', 'cancelled')),
    notes TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 19. SUPPLIER & PEMBELIAN (PURCHASE ORDER)
CREATE TABLE IF NOT EXISTS suppliers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    contact_person VARCHAR(100),
    phone VARCHAR(30),
    email VARCHAR(150),
    address TEXT,
    bank_details TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    po_number VARCHAR(100) UNIQUE NOT NULL,
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) DEFAULT 'ordered' CHECK (status IN ('draft', 'ordered', 'received', 'partial', 'cancelled')),
    payment_status VARCHAR(30) DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partial', 'paid')),
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    ordered_date DATE DEFAULT CURRENT_DATE,
    received_date DATE,
    notes TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 20. KONSINYASI (TITIP JUAL)
CREATE TABLE IF NOT EXISTS consignments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    supplier_id UUID REFERENCES suppliers(id) ON DELETE CASCADE,
    consignment_number VARCHAR(100) UNIQUE NOT NULL,
    start_date DATE DEFAULT CURRENT_DATE,
    end_date DATE,
    status VARCHAR(30) DEFAULT 'active' CHECK (status IN ('active', 'settled', 'returned')),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS consignment_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    consignment_id UUID REFERENCES consignments(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    variant_id UUID REFERENCES product_variants(id) ON DELETE SET NULL,
    initial_qty NUMERIC(10,2) NOT NULL,
    sold_qty NUMERIC(10,2) DEFAULT 0.00,
    returned_qty NUMERIC(10,2) DEFAULT 0.00,
    remaining_qty NUMERIC(10,2) NOT NULL,
    commission_type VARCHAR(20) DEFAULT 'percentage' CHECK (commission_type IN ('percentage', 'fixed')),
    commission_rate NUMERIC(10,2) DEFAULT 0.00,
    unit_cost NUMERIC(12,2) NOT NULL,
    unit_price NUMERIC(12,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS consignment_settlements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    consignment_id UUID REFERENCES consignments(id) ON DELETE CASCADE,
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    total_sold_amount NUMERIC(12,2) NOT NULL,
    store_commission NUMERIC(12,2) NOT NULL,
    supplier_payout NUMERIC(12,2) NOT NULL,
    settlement_date DATE DEFAULT CURRENT_DATE,
    payment_status VARCHAR(30) DEFAULT 'paid',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 21. SHIFT KASIR & PENGELUARAN (EXPENSES)
CREATE TABLE IF NOT EXISTS cashier_shifts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    device_id VARCHAR(150),
    opening_cash NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    closing_cash NUMERIC(12,2),
    expected_cash NUMERIC(12,2),
    cash_difference NUMERIC(12,2),
    total_sales_cash NUMERIC(12,2) DEFAULT 0.00,
    total_sales_non_cash NUMERIC(12,2) DEFAULT 0.00,
    total_refunds NUMERIC(12,2) DEFAULT 0.00,
    total_expenses NUMERIC(12,2) DEFAULT 0.00,
    status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    opened_at TIMESTAMPTZ DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS expense_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES cashier_shifts(id) ON DELETE SET NULL,
    category_id UUID REFERENCES expense_categories(id) ON DELETE SET NULL,
    amount NUMERIC(12,2) NOT NULL,
    payment_method VARCHAR(50) DEFAULT 'kas_laci',
    receipt_image_url TEXT,
    notes TEXT,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    expense_date DATE DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 22. TRANSAKSI PENJUALAN (POS TRANSACTIONS)
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES cashier_shifts(id) ON DELETE SET NULL,
    invoice_number VARCHAR(100) UNIQUE NOT NULL,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    device_id VARCHAR(150),
    items JSONB NOT NULL DEFAULT '[]'::jsonb, -- Array item: product_id, variant_id, name, qty, price, discount, subtotal
    subtotal NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    discount_type VARCHAR(20) DEFAULT 'nominal' CHECK (discount_type IN ('nominal', 'percent')),
    discount_value NUMERIC(12,2) DEFAULT 0.00,
    total_discount NUMERIC(12,2) DEFAULT 0.00,
    tax_amount NUMERIC(12,2) DEFAULT 0.00,
    service_charge NUMERIC(12,2) DEFAULT 0.00,
    shipping_cost NUMERIC(12,2) DEFAULT 0.00,
    grand_total NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    payment_method VARCHAR(50) DEFAULT 'tunai', -- tunai, transfer, qris, custom, piutang, split
    payment_details JSONB DEFAULT '{}'::jsonb,
    paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    change_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) DEFAULT 'completed' CHECK (status IN ('completed', 'hold', 'cancelled', 'refunded')),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 23. LOG SYNC & BACKUP CLOUD
CREATE TABLE IF NOT EXISTS sync_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    device_id VARCHAR(150) NOT NULL,
    sync_type VARCHAR(50) NOT NULL, -- delta_sync, full_sync, stock_reservation
    payload JSONB,
    status VARCHAR(30) DEFAULT 'success',
    synced_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS backups (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    backup_filename VARCHAR(255) NOT NULL,
    backup_size BIGINT,
    file_url TEXT NOT NULL,
    checksum VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- SEED DATA AWAL UNTUK SUBSCRIPTION PLANS
INSERT INTO subscription_plans (name, code, billing_cycle, price, max_devices, max_products, features)
VALUES 
('Paket UMKM Bulanan', 'starter_monthly', 'monthly', 49000, 1, 1000, '["1 HP Kasir", "1000 Produk", "Laporan Standar", "Backup Otomatis"]'::jsonb),
('Paket Bisnis Tahunan', 'pro_yearly', 'yearly', 399000, 3, 10000, '["3 HP Kasir Sync", "10000 Produk", "Multi Satuan & Grosir", "Konsinyasi & PO", "Laporan Lengkap 20+ KPI", "Backup Cloud"]'::jsonb),
('Lifetime Sekali Beli', 'enterprise_lifetime', 'lifetime', 799000, 5, 999999, '["5 HP Kasir Multi-Sync", "Produk Tanpa Batas", "Semua Mode Retail/Grosir/Resto", "Aktivasi Pindah HP", "Lifetime Update"]'::jsonb)
ON CONFLICT (code) DO NOTHING;
