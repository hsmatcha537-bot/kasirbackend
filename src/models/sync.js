const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");
const fs = require("fs");
const path = require("path");

module.exports = {
  createSyncLog: async (data) => {
    try {
      const id = data.id || uuidv4();
      const payloadStr = typeof data.payload === "object" ? JSON.stringify(data.payload) : data.payload || "{}";
      db.prepare(`
        INSERT INTO sync_logs (id, store_id, device_id, sync_type, payload, status)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, data.store_id, data.device_id, data.sync_type, payloadStr, data.status || "success");
      const log = db.prepare("SELECT * FROM sync_logs WHERE id = ?").get(id);
      return { data: log, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createBackupRecord: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare(`
        INSERT INTO backups (id, store_id, backup_filename, backup_size, file_url, checksum, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.backup_filename,
        data.backup_size || 0,
        data.file_url,
        data.checksum || null,
        data.notes || null
      );
      const b = db.prepare("SELECT * FROM backups WHERE id = ?").get(id);
      return { data: b, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getBackups: async (storeId) => {
    try {
      const backups = db.prepare("SELECT * FROM backups WHERE store_id = ? ORDER BY created_at DESC").all(storeId);
      return { data: backups, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getLatestBackup: async (storeId) => {
    try {
      const b = db.prepare("SELECT * FROM backups WHERE store_id = ? ORDER BY created_at DESC LIMIT 1").get(storeId);
      return { data: b || null, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Create automatic SQLite snapshot backup
  createLocalSnapshot: async (storeId) => {
    try {
      const backupDir = process.env.VERCEL
        ? path.join("/tmp", "uploads/backups")
        : path.join(__dirname, "../../uploads/backups");
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const filename = `backup-kasir-${storeId.slice(0, 8)}-${timestamp}.db`;
      const targetPath = path.join(backupDir, filename);

      // SQLite online vacuum/backup to safe file
      await db.backup(targetPath);

      const stats = fs.statSync(targetPath);
      const fileUrl = `/uploads/backups/${filename}`;

      const id = uuidv4();
      db.prepare(`
        INSERT INTO backups (id, store_id, backup_filename, backup_size, file_url, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, storeId, filename, stats.size, fileUrl, "Snapshot Otomatis Anti-Data-Hilang");

      return {
        id,
        filename,
        size: stats.size,
        fileUrl,
        createdAt: new Date().toISOString(),
      };
    } catch (error) {
      console.error("Local Snapshot Error:", error);
      return null;
    }
  },

  // Get unsynced records for cloud synchronization
  getUnsyncedRecords: async (storeId) => {
    try {
      const unsyncedTx = db.prepare("SELECT * FROM transactions WHERE store_id = ? AND is_synced = 0 LIMIT 100").all(storeId);
      const unsyncedProducts = db.prepare("SELECT * FROM products WHERE store_id = ? AND is_synced = 0 LIMIT 100").all(storeId);
      const unsyncedCustomers = db.prepare("SELECT * FROM customers WHERE store_id = ? AND is_synced = 0 LIMIT 100").all(storeId);

      return {
        transactions: unsyncedTx,
        products: unsyncedProducts,
        customers: unsyncedCustomers,
      };
    } catch (error) {
      return { transactions: [], products: [], customers: [] };
    }
  },

  markAsSynced: async (tableName, ids = []) => {
    try {
      if (!ids || ids.length === 0) return;
      const placeholders = ids.map(() => "?").join(",");
      db.prepare(`UPDATE ${tableName} SET is_synced = 1 WHERE id IN (${placeholders})`).run(...ids);
    } catch (error) {
      console.error(`Error marking synced on ${tableName}:`, error);
    }
  },
};
