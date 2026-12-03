const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  getSuppliers: async (storeId) => {
    try {
      const suppliers = db.prepare("SELECT * FROM suppliers WHERE store_id = ? ORDER BY name ASC").all(storeId);
      return { data: suppliers, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createSupplier: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare(`
        INSERT INTO suppliers (id, store_id, name, contact_person, phone, email, address, bank_details)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.name,
        data.contact_person || null,
        data.phone || null,
        data.email || null,
        data.address || null,
        data.bank_details || null
      );
      const s = db.prepare("SELECT * FROM suppliers WHERE id = ?").get(id);
      return { data: s, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createPurchaseOrder: async (data) => {
    try {
      const id = data.id || uuidv4();
      const itemsStr = typeof data.items === "object" ? JSON.stringify(data.items) : data.items || "[]";
      db.prepare(`
        INSERT INTO purchase_orders (id, store_id, supplier_id, po_number, total_amount, status, payment_status, items, ordered_date, notes, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.supplier_id || null,
        data.po_number,
        data.total_amount || 0,
        data.status || "ordered",
        data.payment_status || "unpaid",
        itemsStr,
        data.ordered_date || new Date().toISOString().slice(0, 10),
        data.notes || null,
        data.created_by || null
      );
      const po = db.prepare("SELECT * FROM purchase_orders WHERE id = ?").get(id);
      if (po && typeof po.items === "string") {
        try { po.items = JSON.parse(po.items); } catch (e) { po.items = []; }
      }
      return { data: po, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getPurchaseOrders: async (storeId) => {
    try {
      const pos = db.prepare("SELECT * FROM purchase_orders WHERE store_id = ? ORDER BY created_at DESC").all(storeId);
      pos.forEach((p) => {
        p.suppliers = p.supplier_id ? db.prepare("SELECT * FROM suppliers WHERE id = ?").get(p.supplier_id) : null;
        if (typeof p.items === "string") {
          try { p.items = JSON.parse(p.items); } catch (e) { p.items = []; }
        }
      });
      return { data: pos, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getPoById: async (id, storeId) => {
    try {
      const po = db.prepare("SELECT * FROM purchase_orders WHERE id = ? AND store_id = ?").get(id, storeId);
      if (!po) return { data: null, error: null };
      po.suppliers = po.supplier_id ? db.prepare("SELECT * FROM suppliers WHERE id = ?").get(po.supplier_id) : null;
      if (typeof po.items === "string") {
        try { po.items = JSON.parse(po.items); } catch (e) { po.items = []; }
      }
      return { data: po, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updatePoStatus: async (id, storeId, updateData) => {
    try {
      const keys = Object.keys(updateData);
      const setClause = keys.map((k) => `${k} = ?`).join(", ");
      const values = Object.values(updateData);
      values.push(id, storeId);
      db.prepare(`UPDATE purchase_orders SET ${setClause} WHERE id = ? AND store_id = ?`).run(...values);
      const po = db.prepare("SELECT * FROM purchase_orders WHERE id = ?").get(id);
      return { data: po, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
