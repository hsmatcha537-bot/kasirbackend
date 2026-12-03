const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  getCustomers: async (storeId, search = "") => {
    try {
      let query = "SELECT * FROM customers WHERE store_id = ?";
      const params = [storeId];
      if (search) {
        query += " AND (name LIKE ? OR phone LIKE ?)";
        const s = `%${search}%`;
        params.push(s, s);
      }
      query += " ORDER BY total_spent DESC";
      const customers = db.prepare(query).all(...params);
      return { data: customers, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getCustomerById: async (id, storeId) => {
    try {
      const customer = db.prepare("SELECT * FROM customers WHERE id = ? AND store_id = ?").get(id, storeId);
      if (!customer) return { data: null, error: null };
      customer.customer_debts = db.prepare("SELECT * FROM customer_debts WHERE customer_id = ?").all(id);
      customer.transactions = db.prepare("SELECT * FROM transactions WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20").all(id);
      return { data: customer, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createCustomer: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare(`
        INSERT INTO customers (id, store_id, name, phone, email, address, credit_limit, rfm_segment)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.name,
        data.phone || null,
        data.email || null,
        data.address || null,
        data.credit_limit || 0,
        data.rfm_segment || "Potential"
      );
      const c = db.prepare("SELECT * FROM customers WHERE id = ?").get(id);
      return { data: c, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updateCustomer: async (id, storeId, updateData) => {
    try {
      const keys = Object.keys(updateData);
      const setClause = keys.map((k) => `${k} = ?`).join(", ");
      const values = Object.values(updateData);
      values.push(id, storeId);
      db.prepare(`UPDATE customers SET ${setClause} WHERE id = ? AND store_id = ?`).run(...values);
      const updated = db.prepare("SELECT * FROM customers WHERE id = ?").get(id);
      return { data: updated, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getCustomerDebts: async (storeId, status = "unpaid") => {
    try {
      let query = `
        SELECT d.*, c.name as customer_name, c.phone as customer_phone
        FROM customer_debts d
        JOIN customers c ON d.customer_id = c.id
        WHERE d.store_id = ?
      `;
      const params = [storeId];
      if (status) {
        query += " AND d.status = ?";
        params.push(status);
      }
      query += " ORDER BY d.created_at DESC";
      const debts = db.prepare(query).all(...params);
      return { data: debts, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  recordDebtPayment: async (paymentData) => {
    try {
      const id = paymentData.id || uuidv4();
      db.prepare(`
        INSERT INTO debt_payments (id, store_id, debt_id, customer_id, amount, payment_method, notes, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        paymentData.store_id,
        paymentData.debt_id,
        paymentData.customer_id,
        paymentData.amount,
        paymentData.payment_method || "tunai",
        paymentData.notes || null,
        paymentData.created_by || null
      );
      const pay = db.prepare("SELECT * FROM debt_payments WHERE id = ?").get(id);
      return { data: pay, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updateDebtRemaining: async (debtId, updateData) => {
    try {
      const keys = Object.keys(updateData);
      const setClause = keys.map((k) => `${k} = ?`).join(", ");
      const values = Object.values(updateData);
      values.push(debtId);
      db.prepare(`UPDATE customer_debts SET ${setClause} WHERE id = ?`).run(...values);
      const d = db.prepare("SELECT * FROM customer_debts WHERE id = ?").get(debtId);
      return { data: d, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
