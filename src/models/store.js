const supabase = require("../config/supabase");
const db = require("../config/database");

module.exports = {
  getStoreById: async (id) => {
    try {
      // 1. Supabase Cloud
      const { data: store, error } = await supabase
        .from("stores")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (!error && store) {
        return { data: store, error: null };
      }

      // 2. Local fallback
      const localStore = db.prepare("SELECT * FROM stores WHERE id = ?").get(id);
      return { data: localStore, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updateStore: async (id, updateData) => {
    try {
      // 1. Update Supabase
      const { data: updated, error } = await supabase
        .from("stores")
        .update({ ...updateData, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();

      // 2. Local SQLite
      let localUpdated = null;
      try {
        const keys = Object.keys(updateData);
        if (keys.length > 0) {
          const setClause = keys.map((k) => `${k} = ?`).join(", ");
          const values = Object.values(updateData);
          values.push(id);
          db.prepare(`UPDATE stores SET ${setClause} WHERE id = ?`).run(...values);
        }
        localUpdated = db.prepare("SELECT * FROM stores WHERE id = ?").get(id);
      } catch (e) {}

      if (!error && updated) {
        return { data: updated, error: null };
      }

      if (localUpdated) {
        return { data: localUpdated, error: null };
      }

      return { data: null, error: error || new Error("Toko tidak ditemukan") };
    } catch (error) {
      return { data: null, error };
    }
  },
};
