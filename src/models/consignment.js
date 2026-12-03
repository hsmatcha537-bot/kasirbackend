const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  createConsignment: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare(`
        INSERT INTO consignments (id, store_id, supplier_id, consignment_number, start_date, end_date, status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.supplier_id,
        data.consignment_number,
        data.start_date,
        data.end_date || null,
        data.status || "active",
        data.notes || null
      );
      const c = db.prepare("SELECT * FROM consignments WHERE id = ?").get(id);
      return { data: c, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  addConsignmentItem: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare(`
        INSERT INTO consignment_items (id, consignment_id, product_id, variant_id, initial_qty, remaining_qty, commission_type, commission_rate, unit_cost, unit_price)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.consignment_id,
        data.product_id,
        data.variant_id || null,
        data.initial_qty,
        data.remaining_qty,
        data.commission_type || "percentage",
        data.commission_rate || 0,
        data.unit_cost || 0,
        data.unit_price || 0
      );
      const item = db.prepare("SELECT * FROM consignment_items WHERE id = ?").get(id);
      return { data: item, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getConsignments: async (storeId) => {
    try {
      const consignments = db.prepare("SELECT * FROM consignments WHERE store_id = ? ORDER BY created_at DESC").all(storeId);
      consignments.forEach((c) => {
        c.suppliers = db.prepare("SELECT * FROM suppliers WHERE id = ?").get(c.supplier_id);
        const items = db.prepare("SELECT * FROM consignment_items WHERE consignment_id = ?").all(c.id);
        items.forEach((item) => {
          item.products = db.prepare("SELECT id, name FROM products WHERE id = ?").get(item.product_id);
          item.product_variants = item.variant_id ? db.prepare("SELECT id, name FROM product_variants WHERE id = ?").get(item.variant_id) : null;
        });
        c.consignment_items = items;
      });
      return { data: consignments, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getConsignmentById: async (id, storeId) => {
    try {
      const c = db.prepare("SELECT * FROM consignments WHERE id = ? AND store_id = ?").get(id, storeId);
      if (!c) return { data: null, error: null };
      c.suppliers = db.prepare("SELECT * FROM suppliers WHERE id = ?").get(c.supplier_id);
      const items = db.prepare("SELECT * FROM consignment_items WHERE consignment_id = ?").all(id);
      items.forEach((item) => {
        item.products = db.prepare("SELECT id, name FROM products WHERE id = ?").get(item.product_id);
        item.product_variants = item.variant_id ? db.prepare("SELECT id, name FROM product_variants WHERE id = ?").get(item.variant_id) : null;
      });
      c.consignment_items = items;
      return { data: c, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updateConsignmentItem: async (id, updateData) => {
    try {
      const keys = Object.keys(updateData);
      const setClause = keys.map((k) => `${k} = ?`).join(", ");
      const values = Object.values(updateData);
      values.push(id);
      db.prepare(`UPDATE consignment_items SET ${setClause} WHERE id = ?`).run(...values);
      const item = db.prepare("SELECT * FROM consignment_items WHERE id = ?").get(id);
      return { data: item, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createSettlement: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare(`
        INSERT INTO consignment_settlements (id, consignment_id, store_id, total_sold_amount, store_commission, supplier_payout, settlement_date, payment_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.consignment_id,
        data.store_id,
        data.total_sold_amount,
        data.store_commission,
        data.supplier_payout,
        data.settlement_date,
        data.payment_status || "paid"
      );
      const s = db.prepare("SELECT * FROM consignment_settlements WHERE id = ?").get(id);
      return { data: s, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
