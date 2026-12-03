const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  createTransaction: async (data) => {
    try {
      const id = data.id || uuidv4();
      const itemsStr = typeof data.items === "object" ? JSON.stringify(data.items) : data.items || "[]";
      const detailsStr = typeof data.payment_details === "object" ? JSON.stringify(data.payment_details) : data.payment_details || "{}";
      db.prepare(`
        INSERT INTO transactions (id, store_id, shift_id, invoice_number, customer_id, user_id, device_id, items, subtotal, discount_type, discount_value, total_discount, tax_amount, service_charge, shipping_cost, grand_total, payment_method, payment_details, paid_amount, change_amount, status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.shift_id || null,
        data.invoice_number,
        data.customer_id || null,
        data.user_id || null,
        data.device_id || null,
        itemsStr,
        data.subtotal || 0,
        data.discount_type || "nominal",
        data.discount_value || 0,
        data.total_discount || 0,
        data.tax_amount || 0,
        data.service_charge || 0,
        data.shipping_cost || 0,
        data.grand_total || 0,
        data.payment_method || "tunai",
        detailsStr,
        data.paid_amount || 0,
        data.change_amount || 0,
        data.status || "completed",
        data.notes || null
      );
      const tx = db.prepare("SELECT * FROM transactions WHERE id = ?").get(id);
      if (tx && typeof tx.items === "string") {
        try { tx.items = JSON.parse(tx.items); } catch (e) { tx.items = []; }
      }
      return { data: tx, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getTransactionById: async (id, storeId) => {
    try {
      const tx = db.prepare("SELECT * FROM transactions WHERE id = ? AND store_id = ?").get(id, storeId);
      if (!tx) return { data: null, error: null };
      if (typeof tx.items === "string") {
        try { tx.items = JSON.parse(tx.items); } catch (e) { tx.items = []; }
      }
      tx.stores = db.prepare("SELECT * FROM stores WHERE id = ?").get(storeId);
      tx.users = tx.user_id ? db.prepare("SELECT id, name FROM users WHERE id = ?").get(tx.user_id) : null;
      tx.customers = tx.customer_id ? db.prepare("SELECT * FROM customers WHERE id = ?").get(tx.customer_id) : null;
      return { data: tx, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getAllTransactions: async (storeId, offset = 0, limit = 20, status = "", startDate = "", endDate = "") => {
    try {
      let query = "SELECT * FROM transactions WHERE store_id = ?";
      const params = [storeId];
      if (status) {
        query += " AND status = ?";
        params.push(status);
      }
      if (startDate) {
        query += " AND created_at >= ?";
        params.push(startDate);
      }
      if (endDate) {
        query += " AND created_at <= ?";
        params.push(endDate);
      }
      query += " ORDER BY created_at DESC LIMIT ? OFFSET ?";
      params.push(limit, offset);

      const transactions = db.prepare(query).all(...params);
      transactions.forEach((t) => {
        if (typeof t.items === "string") {
          try { t.items = JSON.parse(t.items); } catch (e) { t.items = []; }
        }
        t.users = t.user_id ? db.prepare("SELECT id, name FROM users WHERE id = ?").get(t.user_id) : null;
        t.customers = t.customer_id ? db.prepare("SELECT id, name, phone FROM customers WHERE id = ?").get(t.customer_id) : null;
      });
      return { data: transactions, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getCountTransactions: async (storeId, status = "", startDate = "", endDate = "") => {
    try {
      let query = "SELECT count(*) as count FROM transactions WHERE store_id = ?";
      const params = [storeId];
      if (status) {
        query += " AND status = ?";
        params.push(status);
      }
      if (startDate) {
        query += " AND created_at >= ?";
        params.push(startDate);
      }
      if (endDate) {
        query += " AND created_at <= ?";
        params.push(endDate);
      }
      const res = db.prepare(query).get(...params);
      return res.count || 0;
    } catch (error) {
      return 0;
    }
  },

  updateTransactionStatus: async (id, storeId, status) => {
    try {
      db.prepare("UPDATE transactions SET status = ? WHERE id = ? AND store_id = ?").run(status, id, storeId);
      const tx = db.prepare("SELECT * FROM transactions WHERE id = ?").get(id);
      return { data: tx, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  recordCustomerDebt: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare(`
        INSERT INTO customer_debts (id, store_id, customer_id, transaction_id, total_debt, remaining_debt, due_date, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.customer_id,
        data.transaction_id || null,
        data.total_debt,
        data.remaining_debt,
        data.due_date || null,
        data.status || "unpaid"
      );
      const debt = db.prepare("SELECT * FROM customer_debts WHERE id = ?").get(id);
      return { data: debt, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
