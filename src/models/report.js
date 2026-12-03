const db = require("../config/database");

module.exports = {
  getCompletedTransactions: async (storeId, startDate, endDate) => {
    try {
      let query = "SELECT * FROM transactions WHERE store_id = ? AND status = 'completed'";
      const params = [storeId];
      if (startDate) {
        query += " AND created_at >= ?";
        params.push(startDate);
      }
      if (endDate) {
        query += " AND created_at <= ?";
        params.push(endDate);
      }
      const transactions = db.prepare(query).all(...params);
      transactions.forEach((t) => {
        if (typeof t.items === "string") {
          try { t.items = JSON.parse(t.items); } catch (e) { t.items = []; }
        }
        t.users = t.user_id ? db.prepare("SELECT id, name FROM users WHERE id = ?").get(t.user_id) : null;
        t.customers = t.customer_id ? db.prepare("SELECT id, name FROM customers WHERE id = ?").get(t.customer_id) : null;
      });
      return { data: transactions, error: null };
    } catch (error) {
      return { data: [], error };
    }
  },

  getStoreExpenses: async (storeId, startDate, endDate) => {
    try {
      let query = `
        SELECT e.*, c.name as category_name
        FROM expenses e
        LEFT JOIN expense_categories c ON e.category_id = c.id
        WHERE e.store_id = ?
      `;
      const params = [storeId];
      if (startDate) {
        query += " AND e.created_at >= ?";
        params.push(startDate);
      }
      if (endDate) {
        query += " AND e.created_at <= ?";
        params.push(endDate);
      }
      const expenses = db.prepare(query).all(...params);
      return { data: expenses, error: null };
    } catch (error) {
      return { data: [], error };
    }
  },

  getStoreProductsWithVariants: async (storeId) => {
    try {
      const products = db.prepare("SELECT * FROM products WHERE store_id = ?").all(storeId);
      products.forEach((p) => {
        p.product_variants = db.prepare("SELECT * FROM product_variants WHERE product_id = ?").all(p.id);
      });
      return { data: products, error: null };
    } catch (error) {
      return { data: [], error };
    }
  },

  getStoreDebts: async (storeId) => {
    try {
      const debts = db.prepare("SELECT * FROM customer_debts WHERE store_id = ?").all(storeId);
      return { data: debts, error: null };
    } catch (error) {
      return { data: [], error };
    }
  },

  getShifts: async (storeId, limit = 30) => {
    try {
      const shifts = db.prepare("SELECT * FROM cashier_shifts WHERE store_id = ? ORDER BY opened_at DESC LIMIT ?").all(storeId, limit);
      shifts.forEach((s) => {
        s.users = s.user_id ? db.prepare("SELECT id, name FROM users WHERE id = ?").get(s.user_id) : null;
      });
      return { data: shifts, error: null };
    } catch (error) {
      return { data: [], error };
    }
  },
};
