const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  getPromotions: async (storeId, activeOnly = false) => {
    try {
      let query = "SELECT * FROM promotions WHERE store_id = ?";
      const params = [storeId];
      if (activeOnly) {
        query += " AND is_active = 1 AND end_date >= datetime('now')";
      }
      query += " ORDER BY created_at DESC";
      const promos = db.prepare(query).all(...params);
      promos.forEach((p) => {
        if (typeof p.rules === "string") {
          try { p.rules = JSON.parse(p.rules); } catch (e) { p.rules = {}; }
        }
      });
      return { data: promos, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getPromoById: async (id, storeId) => {
    try {
      const promo = db.prepare("SELECT * FROM promotions WHERE id = ? AND store_id = ?").get(id, storeId);
      if (promo && typeof promo.rules === "string") {
        try { promo.rules = JSON.parse(promo.rules); } catch (e) { promo.rules = {}; }
      }
      return { data: promo, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createPromo: async (data) => {
    try {
      const id = data.id || uuidv4();
      const rulesStr = typeof data.rules === "object" ? JSON.stringify(data.rules) : data.rules || "{}";
      db.prepare(`
        INSERT INTO promotions (id, store_id, name, promo_type, rules, min_purchase, start_date, end_date, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.store_id,
        data.name,
        data.promo_type,
        rulesStr,
        data.min_purchase || 0,
        data.start_date,
        data.end_date,
        data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1
      );
      const promo = db.prepare("SELECT * FROM promotions WHERE id = ?").get(id);
      if (promo && typeof promo.rules === "string") {
        try { promo.rules = JSON.parse(promo.rules); } catch (e) {}
      }
      return { data: promo, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updatePromo: async (id, storeId, updateData) => {
    try {
      if (updateData.rules && typeof updateData.rules === "object") {
        updateData.rules = JSON.stringify(updateData.rules);
      }
      const keys = Object.keys(updateData);
      const setClause = keys.map((k) => `${k} = ?`).join(", ");
      const values = Object.values(updateData);
      values.push(id, storeId);
      db.prepare(`UPDATE promotions SET ${setClause} WHERE id = ? AND store_id = ?`).run(...values);
      const promo = db.prepare("SELECT * FROM promotions WHERE id = ?").get(id);
      return { data: promo, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  deletePromo: async (id, storeId) => {
    try {
      db.prepare("DELETE FROM promotions WHERE id = ? AND store_id = ?").run(id, storeId);
      return { error: null };
    } catch (error) {
      return { error };
    }
  },
};
