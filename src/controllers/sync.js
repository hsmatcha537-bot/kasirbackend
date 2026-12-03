const syncModel = require("../models/sync");
const productModel = require("../models/product");
const promoModel = require("../models/promo");
const transactionModel = require("../models/transaction");
const wrapper = require("../utils/wrapper");
const path = require("path");
const fs = require("fs");

module.exports = {
  pullMasterData: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data: categories } = await productModel.getCategories(storeId);
      const { data: products } = await productModel.getAllProducts(storeId, 0, 10000);
      const { data: promotions } = await promoModel.getPromotions(storeId, true);

      return wrapper.response(res, 200, "Master data untuk inisialisasi / sinkronisasi offline HP", {
        timestamp: new Date().toISOString(),
        categories: categories || [],
        products: products || [],
        promotions: promotions || [],
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  pushTransactions: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const userId = req.user.userId;
      const { deviceId, offlineTransactions = [] } = req.body;

      if (!offlineTransactions || offlineTransactions.length === 0) {
        return wrapper.response(res, 400, "Daftar transaksi offline tidak boleh kosong.");
      }

      const syncedResults = [];
      const failedResults = [];

      for (const tx of offlineTransactions) {
        try {
          const { data: created, error } = await transactionModel.createTransaction({
            store_id: storeId,
            user_id: userId,
            device_id: deviceId,
            invoice_number: tx.invoiceNumber,
            customer_id: tx.customerId || null,
            items: tx.items,
            subtotal: tx.subtotal,
            grand_total: tx.grandTotal,
            total_discount: tx.totalDiscount || 0,
            tax_amount: tx.taxAmount || 0,
            payment_method: tx.paymentMethod || "tunai",
            paid_amount: tx.paidAmount || tx.grandTotal,
            change_amount: tx.changeAmount || 0,
            status: "completed",
            notes: `Synced from device ${deviceId}`,
          });

          if (error) {
            failedResults.push({ invoiceNumber: tx.invoiceNumber, error: error.message });
          } else {
            syncedResults.push(created);
          }
        } catch (err) {
          failedResults.push({ invoiceNumber: tx.invoiceNumber, error: err.message });
        }
      }

      await syncModel.createSyncLog({
        store_id: storeId,
        device_id: deviceId || "UNKNOWN",
        sync_type: "push_transactions",
        payload: { syncedCount: syncedResults.length, failedCount: failedResults.length },
        status: failedResults.length === 0 ? "success" : "partial",
      });

      return wrapper.response(res, 200, "Sinkronisasi transaksi offline selesai", {
        syncedCount: syncedResults.length,
        failedCount: failedResults.length,
        synced: syncedResults,
        failed: failedResults,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  // Fitur Sync & Anti-Data-Hilang: Buat snapshot instan & sinkronkan data
  cloudSync: async (req, res) => {
    try {
      const storeId = req.user.storeId;

      // 1. Buat Snapshot Backup Lokal Otomatis
      const snapshot = await syncModel.createLocalSnapshot(storeId);

      // 2. Ambil data yang belum tersinkron
      const unsynced = await syncModel.getUnsyncedRecords(storeId);

      // 3. Cek apakah ada konfigurasi Supabase Cloud
      const isCloudConfigured = process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes("placeholder");
      let cloudSyncStatus = "local_snapshot_only";
      let cloudSyncedCount = 0;

      if (isCloudConfigured) {
        try {
          const supabase = require("../config/supabase");
          if (unsynced.transactions.length > 0) {
            const { error: txErr } = await supabase.from("transactions").upsert(unsynced.transactions);
            if (!txErr) {
              await syncModel.markAsSynced("transactions", unsynced.transactions.map((t) => t.id));
              cloudSyncedCount += unsynced.transactions.length;
            }
          }
          if (unsynced.products.length > 0) {
            const { error: prodErr } = await supabase.from("products").upsert(unsynced.products);
            if (!prodErr) {
              await syncModel.markAsSynced("products", unsynced.products.map((p) => p.id));
              cloudSyncedCount += unsynced.products.length;
            }
          }
          cloudSyncStatus = "cloud_synced_success";
        } catch (cloudErr) {
          cloudSyncStatus = "cloud_sync_failed_but_local_snapshot_saved: " + cloudErr.message;
        }
      }

      return wrapper.response(res, 200, "Proses Sync & Proteksi Data Berhasil!", {
        protection: "Data berhasil diamankan dengan snapshot lokal",
        snapshot,
        unsyncedQueue: {
          transactionsCount: unsynced.transactions.length,
          productsCount: unsynced.products.length,
          customersCount: unsynced.customers.length,
        },
        cloudSync: {
          configured: isCloudConfigured,
          status: cloudSyncStatus,
          syncedCount: cloudSyncedCount,
        },
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  uploadBackup: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const file = req.file;

      if (!file) {
        return wrapper.response(res, 400, "File backup database (.db / .sqlite / .json) tidak ditemukan");
      }

      const backupUrl = `/uploads/${file.filename}`;
      const { data, error } = await syncModel.createBackupRecord({
        store_id: storeId,
        backup_filename: file.originalname,
        backup_size: file.size,
        file_url: backupUrl,
        notes: req.body.notes || "Backup manual dari aplikasi kasir",
      });

      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 201, "Backup database berhasil disimpan", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getBackups: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data, error } = await syncModel.getBackups(storeId);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Daftar riwayat backup", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getLatestBackup: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data, error } = await syncModel.getLatestBackup(storeId);
      if (error || !data) return wrapper.response(res, 404, "Belum ada backup data untuk toko ini");
      return wrapper.response(res, 200, "Backup terbaru untuk Restore data", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  // Download langsung file database kasir.db saat ini
  downloadDbFile: (req, res) => {
    const dbPath = process.env.VERCEL
      ? path.join("/tmp", "database/kasir.db")
      : path.join(__dirname, "../../database/kasir.db");
    if (!fs.existsSync(dbPath)) {
      return wrapper.response(res, 404, "File database belum dibuat");
    }
    return res.download(dbPath, `kasir-backup-${new Date().toISOString().slice(0, 10)}.db`);
  },
};
