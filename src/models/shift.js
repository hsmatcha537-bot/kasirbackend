const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  getCurrentOpenShift: async (storeId, userId) => {
    try {
      const shift = db.prepare("SELECT * FROM cashier_shifts WHERE store_id = ? AND user_id = ? AND status = 'open' ORDER BY opened_at DESC LIMIT 1").get(storeId, userId);
      return { data: shift || null, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  openShift: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare(`
        INSERT INTO cashier_shifts (id, store_id, user_id, device_id, opening_cash, status, opened_at, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.user_id || null,
        data.device_id || null,
        data.opening_cash || 0,
        "open",
        data.opened_at || new Date().toISOString(),
        data.notes || null
      );
      const shift = db.prepare("SELECT * FROM cashier_shifts WHERE id = ?").get(id);
      return { data: shift, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  closeShift: async (id, updateData) => {
    try {
      const keys = Object.keys(updateData);
      const setClause = keys.map((k) => `${k} = ?`).join(", ");
      const values = Object.values(updateData);
      values.push(id);
      db.prepare(`UPDATE cashier_shifts SET ${setClause} WHERE id = ?`).run(...values);
      const shift = db.prepare("SELECT * FROM cashier_shifts WHERE id = ?").get(id);
      return { data: shift, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getShiftById: async (id, storeId) => {
    try {
      const shift = db.prepare("SELECT * FROM cashier_shifts WHERE id = ? AND store_id = ?").get(id, storeId);
      if (!shift) return { data: null, error: null };
      shift.users = shift.user_id ? db.prepare("SELECT id, name FROM users WHERE id = ?").get(shift.user_id) : null;
      shift.expenses = db.prepare("SELECT * FROM expenses WHERE shift_id = ?").all(id);
      return { data: shift, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getShiftTransactions: async (shiftId) => {
    try {
      const txs = db.prepare("SELECT * FROM transactions WHERE shift_id = ?").all(shiftId);
      return { data: txs, error: null };
    } catch (error) {
      return { data: [], error };
    }
  },

  // Expenses
  createExpense: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare(`
        INSERT INTO expenses (id, store_id, shift_id, category_id, amount, payment_method, receipt_image_url, notes, user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.shift_id || null,
        data.category_id || null,
        data.amount,
        data.payment_method || "kas_laci",
        data.receipt_image_url || null,
        data.notes || null,
        data.user_id || null
      );
      const exp = db.prepare("SELECT * FROM expenses WHERE id = ?").get(id);
      return { data: exp, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getExpenses: async (storeId, shiftId = null) => {
    try {
      let query = `
        SELECT e.*, c.name as category_name, u.name as user_name
        FROM expenses e
        LEFT JOIN expense_categories c ON e.category_id = c.id
        LEFT JOIN users u ON e.user_id = u.id
        WHERE e.store_id = ?
      `;
      const params = [storeId];
      if (shiftId) {
        query += " AND e.shift_id = ?";
        params.push(shiftId);
      }
      query += " ORDER BY e.created_at DESC";
      const expenses = db.prepare(query).all(...params);
      return { data: expenses, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createExpenseCategory: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare("INSERT INTO expense_categories (id, store_id, name) VALUES (?, ?, ?)").run(
        id,
        data.store_id,
        data.name
      );
      const cat = db.prepare("SELECT * FROM expense_categories WHERE id = ?").get(id);
      return { data: cat, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getExpenseCategories: async (storeId) => {
    try {
      const categories = db.prepare("SELECT * FROM expense_categories WHERE store_id = ?").all(storeId);
      return { data: categories, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getActiveStoreShifts: async (storeId) => {
    try {
      const shifts = db.prepare(`
        SELECT s.*, u.name as user_name, u.email as user_email, u.role as user_role
        FROM cashier_shifts s
        LEFT JOIN users u ON s.user_id = u.id
        WHERE s.store_id = ? AND s.status = 'open'
        ORDER BY s.opened_at DESC
      `).all(storeId);

      shifts.forEach((s) => {
        const stats = db.prepare(`
          SELECT COUNT(*) as tx_count, COALESCE(SUM(grand_total), 0) as total_sales
          FROM transactions
          WHERE shift_id = ? AND status = 'completed'
        `).get(s.id);
        s.tx_count = stats?.tx_count || 0;
        s.current_sales = stats?.total_sales || 0;
      });

      return { data: shifts, error: null };
    } catch (error) {
      return { data: [], error };
    }
  },
};
