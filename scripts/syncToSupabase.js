require("dotenv").config();
const db = require("../src/config/database");
const supabase = require("../src/config/supabase");

async function syncToSupabase() {
  console.log("====================================================");
  console.log("🚀 MEMULAI SINKRONISASI DATA KE SUPABASE CLOUD");
  console.log("====================================================");

  if (!process.env.SUPABASE_URL || process.env.SUPABASE_URL.includes("your-project-ref") || process.env.SUPABASE_URL.includes("placeholder")) {
    console.error("❌ ERROR: SUPABASE_URL atau SUPABASE_KEY di file .env belum diisi dengan kredensial Supabase Anda yang asli.");
    console.log("👉 Silakan buka file .env dan isi SUPABASE_URL & SUPABASE_KEY terlebih dahulu.");
    process.exit(1);
  }

  try {
    // 1. STORES
    const stores = db.prepare("SELECT * FROM stores").all();
    if (stores.length > 0) {
      const cleanStores = stores.map((s) => {
        const { is_synced, ...rest } = s;
        return rest;
      });
      const { error } = await supabase.from("stores").upsert(cleanStores);
      if (error) throw new Error("Gagal sync stores: " + error.message);
      console.log(`[✓] Stores berhasil disinkronkan: ${stores.length} data`);
    }

    // 2. USERS
    const users = db.prepare("SELECT * FROM users").all();
    if (users.length > 0) {
      const cleanUsers = users.map((u) => {
        const { is_synced, ...rest } = u;
        if (typeof rest.permissions === "string") {
          try { rest.permissions = JSON.parse(rest.permissions); } catch (e) { rest.permissions = {}; }
        }
        return rest;
      });
      const { error } = await supabase.from("users").upsert(cleanUsers, { onConflict: "email" });
      if (error) throw new Error("Gagal sync users: " + error.message);
      console.log(`[✓] Users berhasil disinkronkan: ${users.length} data`);
    }

    // 3. SUBSCRIPTION PLANS
    const plans = db.prepare("SELECT * FROM subscription_plans").all();
    if (plans.length > 0) {
      const cleanPlans = plans.map((p) => {
        const copy = { ...p };
        if (typeof copy.features === "string") {
          try { copy.features = JSON.parse(copy.features); } catch (e) { copy.features = []; }
        }
        return copy;
      });
      const { error } = await supabase.from("subscription_plans").upsert(cleanPlans, { onConflict: "code" });
      if (error) throw new Error("Gagal sync subscription_plans: " + error.message);
      console.log(`[✓] Subscription Plans berhasil disinkronkan: ${plans.length} data`);
    }

    // 4. SUBSCRIPTIONS
    const subscriptions = db.prepare("SELECT * FROM subscriptions").all();
    if (subscriptions.length > 0) {
      const cleanSubs = subscriptions.map((s) => {
        const { is_synced, ...rest } = s;
        return rest;
      });
      const { error } = await supabase.from("subscriptions").upsert(cleanSubs);
      if (error) throw new Error("Gagal sync subscriptions: " + error.message);
      console.log(`[✓] Subscriptions berhasil disinkronkan: ${subscriptions.length} data`);
    }

    // 5. DEVICE LICENSES
    const licenses = db.prepare("SELECT * FROM device_licenses").all();
    if (licenses.length > 0) {
      const cleanLicenses = licenses.map((l) => {
        const { is_synced, ...rest } = l;
        return rest;
      });
      const { error } = await supabase.from("device_licenses").upsert(cleanLicenses, { onConflict: "license_key" });
      if (error) throw new Error("Gagal sync device_licenses: " + error.message);
      console.log(`[✓] Device Licenses berhasil disinkronkan: ${licenses.length} data`);
    }

    // 6. CATEGORIES
    const categories = db.prepare("SELECT * FROM categories").all();
    if (categories.length > 0) {
      const cleanCats = categories.map((c) => {
        const { is_synced, ...rest } = c;
        return rest;
      });
      const { error } = await supabase.from("categories").upsert(cleanCats);
      if (error) throw new Error("Gagal sync categories: " + error.message);
      console.log(`[✓] Categories berhasil disinkronkan: ${categories.length} data`);
    }

    // 7. PRODUCTS
    const products = db.prepare("SELECT * FROM products").all();
    if (products.length > 0) {
      const cleanProducts = products.map((p) => {
        const { is_synced, ...rest } = p;
        return rest;
      });
      const { error } = await supabase.from("products").upsert(cleanProducts);
      if (error) throw new Error("Gagal sync products: " + error.message);
      console.log(`[✓] Products berhasil disinkronkan: ${products.length} data`);
    }

    // 8. PRODUCT VARIANTS
    const variants = db.prepare("SELECT * FROM product_variants").all();
    if (variants.length > 0) {
      const cleanVariants = variants.map((v) => {
        const { is_synced, ...rest } = v;
        return rest;
      });
      const { error } = await supabase.from("product_variants").upsert(cleanVariants);
      if (error) throw new Error("Gagal sync product_variants: " + error.message);
      console.log(`[✓] Product Variants berhasil disinkronkan: ${variants.length} data`);
    }

    // 9. PRODUCT UNITS
    const units = db.prepare("SELECT * FROM product_units").all();
    if (units.length > 0) {
      const { error } = await supabase.from("product_units").upsert(units);
      if (error) throw new Error("Gagal sync product_units: " + error.message);
      console.log(`[✓] Product Units berhasil disinkronkan: ${units.length} data`);
    }

    // 10. PRODUCT PRICE TIERS
    const tiers = db.prepare("SELECT * FROM product_price_tiers").all();
    if (tiers.length > 0) {
      const { error } = await supabase.from("product_price_tiers").upsert(tiers);
      if (error) throw new Error("Gagal sync product_price_tiers: " + error.message);
      console.log(`[✓] Price Tiers berhasil disinkronkan: ${tiers.length} data`);
    }

    // 11. CUSTOMERS
    const customers = db.prepare("SELECT * FROM customers").all();
    if (customers.length > 0) {
      const cleanCustomers = customers.map((c) => {
        const { is_synced, ...rest } = c;
        return rest;
      });
      const { error } = await supabase.from("customers").upsert(cleanCustomers);
      if (error) throw new Error("Gagal sync customers: " + error.message);
      console.log(`[✓] Customers berhasil disinkronkan: ${customers.length} data`);
    }

    // 12. PROMOTIONS
    const promos = db.prepare("SELECT * FROM promotions").all();
    if (promos.length > 0) {
      const cleanPromos = promos.map((p) => {
        const { is_synced, ...rest } = p;
        if (typeof rest.rules === "string") {
          try { rest.rules = JSON.parse(rest.rules); } catch (e) { rest.rules = {}; }
        }
        return rest;
      });
      const { error } = await supabase.from("promotions").upsert(cleanPromos);
      if (error) throw new Error("Gagal sync promotions: " + error.message);
      console.log(`[✓] Promotions berhasil disinkronkan: ${promos.length} data`);
    }

    // 13. SHIFTS
    const shifts = db.prepare("SELECT * FROM cashier_shifts").all();
    if (shifts.length > 0) {
      const cleanShifts = shifts.map((s) => {
        const { is_synced, ...rest } = s;
        return rest;
      });
      const { error } = await supabase.from("cashier_shifts").upsert(cleanShifts);
      if (error) throw new Error("Gagal sync cashier_shifts: " + error.message);
      console.log(`[✓] Cashier Shifts berhasil disinkronkan: ${shifts.length} data`);
    }

    // 14. EXPENSES
    const expenses = db.prepare("SELECT * FROM expenses").all();
    if (expenses.length > 0) {
      const cleanExpenses = expenses.map((e) => {
        const { is_synced, ...rest } = e;
        return rest;
      });
      const { error } = await supabase.from("expenses").upsert(cleanExpenses);
      if (error) throw new Error("Gagal sync expenses: " + error.message);
      console.log(`[✓] Expenses berhasil disinkronkan: ${expenses.length} data`);
    }

    // 15. TRANSACTIONS
    const transactions = db.prepare("SELECT * FROM transactions").all();
    if (transactions.length > 0) {
      const cleanTxs = transactions.map((t) => {
        const { is_synced, ...rest } = t;
        if (typeof rest.items === "string") {
          try { rest.items = JSON.parse(rest.items); } catch (e) { rest.items = []; }
        }
        if (typeof rest.payment_details === "string") {
          try { rest.payment_details = JSON.parse(rest.payment_details); } catch (e) { rest.payment_details = {}; }
        }
        return rest;
      });
      const { error } = await supabase.from("transactions").upsert(cleanTxs, { onConflict: "invoice_number" });
      if (error) throw new Error("Gagal sync transactions: " + error.message);
      console.log(`[✓] Transactions berhasil disinkronkan: ${transactions.length} data`);
    }

    // Tandai semua data lokal sebagai is_synced = 1
    db.prepare("UPDATE stores SET is_synced = 1").run();
    db.prepare("UPDATE users SET is_synced = 1").run();
    db.prepare("UPDATE products SET is_synced = 1").run();
    db.prepare("UPDATE transactions SET is_synced = 1").run();
    db.prepare("UPDATE customers SET is_synced = 1").run();

    console.log("====================================================");
    console.log("🎉 SEMUA DATA DATABASE BERHASIL DISINKRONKAN KE SUPABASE!");
    console.log("====================================================");
    process.exit(0);
  } catch (err) {
    console.error("❌ Terjadi kesalahan saat sinkronisasi:", err.message);
    process.exit(1);
  }
}

syncToSupabase();
