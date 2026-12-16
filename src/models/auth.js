const supabase = require("../config/supabase");
const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  findUserByEmail: async (email) => {
    try {
      // 1. Query Real Supabase Cloud
      const { data: user, error } = await supabase
        .from("users")
        .select("*, stores(*)")
        .eq("email", email)
        .maybeSingle();

      if (!error && user) {
        if (typeof user.permissions === "string") {
          try { user.permissions = JSON.parse(user.permissions); } catch (e) { user.permissions = {}; }
        }
        return { data: user, error: null };
      }

      // 2. Local fallback
      const localUser = db.prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?)").get(email.trim());
      if (localUser) {
        localUser.stores = db.prepare("SELECT * FROM stores WHERE id = ?").get(localUser.store_id);
        if (typeof localUser.permissions === "string") {
          try { localUser.permissions = JSON.parse(localUser.permissions); } catch (e) { localUser.permissions = {}; }
        }
        return { data: localUser, error: null };
      }

      return { data: null, error: error || null };
    } catch (error) {
      return { data: null, error };
    }
  },

  findUserById: async (id) => {
    try {
      // 1. Query Real Supabase Cloud
      const { data: user, error } = await supabase
        .from("users")
        .select("*, stores(*)")
        .eq("id", id)
        .maybeSingle();

      if (!error && user) {
        if (typeof user.permissions === "string") {
          try { user.permissions = JSON.parse(user.permissions); } catch (e) { user.permissions = {}; }
        }
        return { data: user, error: null };
      }

      // 2. Local fallback
      const localUser = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
      if (localUser) {
        localUser.stores = db.prepare("SELECT * FROM stores WHERE id = ?").get(localUser.store_id);
        if (typeof localUser.permissions === "string") {
          try { localUser.permissions = JSON.parse(localUser.permissions); } catch (e) { localUser.permissions = {}; }
        }
        return { data: localUser, error: null };
      }

      return { data: null, error: error || null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createStore: async (storeData) => {
    try {
      const id = storeData.id || uuidv4();
      const payload = {
        id,
        name: storeData.name,
        owner_name: storeData.owner_name || null,
        phone: storeData.phone || null,
        address: storeData.address || null,
        business_mode: storeData.business_mode || "retail",
        logo_url: storeData.logo_url || null,
        receipt_header: storeData.receipt_header || null,
        receipt_footer: storeData.receipt_footer || null,
      };

      // 1. Insert into Supabase Cloud
      const { data: cloudStore, error } = await supabase
        .from("stores")
        .insert(payload)
        .select()
        .single();

      // 2. Also save to local SQLite
      try {
        db.prepare(`
          INSERT INTO stores (id, name, owner_name, phone, address, business_mode, logo_url, receipt_header, receipt_footer)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          payload.name,
          payload.owner_name,
          payload.phone,
          payload.address,
          payload.business_mode,
          payload.logo_url,
          payload.receipt_header,
          payload.receipt_footer
        );
      } catch (e) {}

      if (!error && cloudStore) {
        return { data: cloudStore, error: null };
      }

      return { data: payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createUser: async (userData) => {
    try {
      const id = userData.id || uuidv4();
      const permissions = typeof userData.permissions === "object" ? userData.permissions : {};
      const payload = {
        id,
        store_id: userData.store_id,
        name: userData.name,
        email: userData.email,
        password: userData.password,
        role: userData.role || "cashier",
        pin_code: userData.pin_code || null,
        permissions,
        is_active: userData.is_active !== undefined ? Boolean(userData.is_active) : true,
      };

      // 1. Insert into Supabase Cloud
      const { data: cloudUser, error } = await supabase
        .from("users")
        .insert(payload)
        .select()
        .single();

      // 2. Also save to local SQLite
      try {
        db.prepare(`
          INSERT INTO users (id, store_id, name, email, password, role, pin_code, permissions, is_active)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          payload.store_id,
          payload.name,
          payload.email,
          payload.password,
          payload.role,
          payload.pin_code,
          JSON.stringify(permissions),
          payload.is_active ? 1 : 0
        );
      } catch (e) {}

      if (!error && cloudUser) {
        return { data: cloudUser, error: null };
      }

      return { data: payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getStoreUsers: async (storeId) => {
    try {
      // 1. Query Supabase
      const { data: users, error } = await supabase
        .from("users")
        .select("id, name, email, role, permissions, is_active, created_at, updated_at")
        .eq("store_id", storeId);

      if (!error && users) {
        users.forEach((u) => {
          if (typeof u.permissions === "string") {
            try { u.permissions = JSON.parse(u.permissions); } catch (e) { u.permissions = {}; }
          }
        });
        return { data: users, error: null };
      }

      // 2. Local fallback
      const localUsers = db.prepare("SELECT id, name, email, role, permissions, is_active, created_at FROM users WHERE store_id = ?").all(storeId);
      localUsers.forEach((u) => {
        if (typeof u.permissions === "string") {
          try { u.permissions = JSON.parse(u.permissions); } catch (e) { u.permissions = {}; }
        }
      });
      return { data: localUsers, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updateUser: async (id, updateData) => {
    try {
      // 1. Update Supabase
      const { data: user, error } = await supabase
        .from("users")
        .update({ ...updateData, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("id, store_id, name, email, role, pin_code, permissions, is_active, created_at, updated_at")
        .single();

      // 2. Local update
      let localUser = null;
      try {
        const sqliteData = { ...updateData };
        if (sqliteData.is_active !== undefined) {
          sqliteData.is_active = sqliteData.is_active ? 1 : 0;
        }
        if (sqliteData.permissions && typeof sqliteData.permissions === "object") {
          sqliteData.permissions = JSON.stringify(sqliteData.permissions);
        }
        const keys = Object.keys(sqliteData);
        if (keys.length > 0) {
          const setClause = keys.map((k) => `${k} = ?`).join(", ");
          const values = Object.values(sqliteData);
          values.push(id);
          db.prepare(`UPDATE users SET ${setClause}, updated_at = datetime('now') WHERE id = ?`).run(...values);
        }
        localUser = db
          .prepare("SELECT id, store_id, name, email, role, pin_code, permissions, is_active, created_at, updated_at FROM users WHERE id = ?")
          .get(id);
        if (localUser && typeof localUser.permissions === "string") {
          try { localUser.permissions = JSON.parse(localUser.permissions); } catch (e) { localUser.permissions = {}; }
        }
      } catch (e) {}

      if (!error && user) {
        if (typeof user.permissions === "string") {
          try { user.permissions = JSON.parse(user.permissions); } catch (e) { user.permissions = {}; }
        }
        return { data: user, error: null };
      }

      if (localUser) {
        return { data: localUser, error: null };
      }

      return { data: null, error: error || new Error("User tidak ditemukan") };
    } catch (error) {
      return { data: null, error };
    }
  },

  updateUserStatus: async (id, isActive) => {
    try {
      // 1. Update Supabase
      const { data: user, error } = await supabase
        .from("users")
        .update({ is_active: Boolean(isActive), updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("id, store_id, name, email, role, pin_code, permissions, is_active, created_at, updated_at")
        .single();

      // 2. Local update
      let localUser = null;
      try {
        db.prepare("UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?").run(isActive ? 1 : 0, id);
        localUser = db
          .prepare("SELECT id, store_id, name, email, role, pin_code, permissions, is_active, created_at, updated_at FROM users WHERE id = ?")
          .get(id);
      } catch (e) {}

      if (!error && user) {
        return { data: user, error: null };
      }

      if (localUser) {
        return { data: localUser, error: null };
      }

      return { data: null, error: error || new Error("User tidak ditemukan") };
    } catch (error) {
      return { data: null, error };
    }
  },

  deleteUser: async (id) => {
    try {
      await supabase.from("users").delete().eq("id", id);
      try {
        db.prepare("DELETE FROM users WHERE id = ?").run(id);
      } catch (e) {}
      return { data: true, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
