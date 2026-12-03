const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  createPreOrder: async (data) => {
    try {
      const id = data.id || uuidv4();
      const itemsStr = typeof data.items === "object" ? JSON.stringify(data.items) : data.items || "[]";
      db.prepare(`
        INSERT INTO pre_orders (id, store_id, customer_id, po_number, pickup_date, items, subtotal, discount, tax, total_amount, down_payment, remaining_amount, payment_status, fulfillment_status, notes, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.customer_id || null,
        data.po_number,
        data.pickup_date,
        itemsStr,
        data.subtotal || 0,
        data.discount || 0,
        data.tax || 0,
        data.total_amount || 0,
        data.down_payment || 0,
        data.remaining_amount || 0,
        data.payment_status || "unpaid",
        data.fulfillment_status || "pending",
        data.notes || null,
        data.created_by || null
      );
      const po = db.prepare("SELECT * FROM pre_orders WHERE id = ?").get(id);
      if (po && typeof po.items === "string") {
        try { po.items = JSON.parse(po.items); } catch (e) { po.items = []; }
      }
      return { data: po, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getAllPreOrders: async (storeId, fulfillmentStatus = "") => {
    try {
      let query = "SELECT * FROM pre_orders WHERE store_id = ?";
      const params = [storeId];
      if (fulfillmentStatus) {
        query += " AND fulfillment_status = ?";
        params.push(fulfillmentStatus);
      }
      query += " ORDER BY pickup_date ASC";
      const pos = db.prepare(query).all(...params);
      pos.forEach((p) => {
        if (typeof p.items === "string") {
          try { p.items = JSON.parse(p.items); } catch (e) { p.items = []; }
        }
        p.customers = p.customer_id ? db.prepare("SELECT * FROM customers WHERE id = ?").get(p.customer_id) : null;
      });
      return { data: pos, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getPreOrderById: async (id, storeId) => {
    try {
      const po = db.prepare("SELECT * FROM pre_orders WHERE id = ? AND store_id = ?").get(id, storeId);
      if (!po) return { data: null, error: null };
      if (typeof po.items === "string") {
        try { po.items = JSON.parse(po.items); } catch (e) { po.items = []; }
      }
      po.customers = po.customer_id ? db.prepare("SELECT * FROM customers WHERE id = ?").get(po.customer_id) : null;
      return { data: po, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updatePreOrderStatus: async (id, storeId, updateData) => {
    try {
      const keys = Object.keys(updateData);
      const setClause = keys.map((k) => `${k} = ?`).join(", ");
      const values = Object.values(updateData);
      values.push(id, storeId);
      db.prepare(`UPDATE pre_orders SET ${setClause} WHERE id = ? AND store_id = ?`).run(...values);
      const po = db.prepare("SELECT * FROM pre_orders WHERE id = ?").get(id);
      return { data: po, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
