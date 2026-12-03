const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  getPlans: async () => {
    try {
      const plans = db.prepare("SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY price ASC").all();
      plans.forEach((p) => {
        if (typeof p.features === "string") {
          try { p.features = JSON.parse(p.features); } catch (e) { p.features = []; }
        }
      });
      return { data: plans, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getPlanById: async (id) => {
    try {
      const plan = db.prepare("SELECT * FROM subscription_plans WHERE id = ?").get(id);
      if (plan && typeof plan.features === "string") {
        try { plan.features = JSON.parse(plan.features); } catch (e) { plan.features = []; }
      }
      return { data: plan, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getStoreActiveSubscription: async (storeId) => {
    try {
      const sub = db.prepare("SELECT * FROM subscriptions WHERE store_id = ? ORDER BY created_at DESC LIMIT 1").get(storeId);
      if (!sub) return { data: null, error: null };
      const plan = db.prepare("SELECT * FROM subscription_plans WHERE id = ?").get(sub.plan_id);
      sub.subscription_plans = plan;
      return { data: sub, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createPaymentTransaction: async (data) => {
    try {
      const id = data.id || uuidv4();
      const payloadStr = typeof data.payload === "object" ? JSON.stringify(data.payload) : data.payload || "{}";
      db.prepare(`
        INSERT INTO payment_transactions (id, store_id, order_id, amount, payment_type, transaction_status, snap_token, payment_url, payload)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.order_id,
        data.amount,
        data.payment_type || null,
        data.transaction_status || "pending",
        data.snap_token || null,
        data.payment_url || null,
        payloadStr
      );
      const record = db.prepare("SELECT * FROM payment_transactions WHERE id = ?").get(id);
      return { data: record, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updatePaymentTransaction: async (orderId, updateData) => {
    try {
      const keys = Object.keys(updateData);
      const setClause = keys.map((k) => `${k} = ?`).join(", ");
      const values = Object.values(updateData);
      values.push(orderId);
      db.prepare(`UPDATE payment_transactions SET ${setClause} WHERE order_id = ?`).run(...values);
      const record = db.prepare("SELECT * FROM payment_transactions WHERE order_id = ?").get(orderId);
      if (record && typeof record.payload === "string") {
        try { record.payload = JSON.parse(record.payload); } catch (e) {}
      }
      return { data: record, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createSubscription: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare(`
        INSERT INTO subscriptions (id, store_id, plan_id, status, start_date, end_date, payment_order_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.plan_id,
        data.status || "active",
        data.start_date,
        data.end_date,
        data.payment_order_id || null
      );
      const sub = db.prepare("SELECT * FROM subscriptions WHERE id = ?").get(id);
      return { data: sub, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
