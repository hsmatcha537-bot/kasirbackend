const supabase = require("../config/supabase");
const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  getAllVendorLicenses: async () => {
    try {
      // 1. Query Supabase Cloud
      const { data: licenses, error } = await supabase
        .from("device_licenses")
        .select("*, stores(*)")
        .order("created_at", { ascending: false });

      if (!error && licenses) {
        // Ambil email owner per store agar WebAdmin menampilkan akun login yang sebenarnya
        let ownerEmailByStore = {};
        try {
          const { data: owners } = await supabase
            .from("users")
            .select("store_id, email, role")
            .eq("role", "owner");
          (owners || []).forEach((u) => {
            if (u.store_id && !ownerEmailByStore[u.store_id]) {
              ownerEmailByStore[u.store_id] = u.email;
            }
          });
        } catch (e) {}

        const formatted = licenses.map((l) => ({
          ...l,
          buyer_name: l.buyer_name || l.stores?.owner_name || null,
          buyer_phone: l.buyer_phone || l.stores?.phone || null,
          buyer_email: l.buyer_email || ownerEmailByStore[l.store_id] || null,
          store_name: l.stores?.name,
          store_owner: l.stores?.owner_name,
          business_mode: l.stores?.business_mode,
          store_phone: l.stores?.phone,
        }));
        return { data: formatted, error: null };
      }

      // 2. Local fallback
      const localLic = db.prepare(`
        SELECT l.*, s.name as store_name, s.owner_name as store_owner, s.business_mode, s.phone as store_phone
        FROM device_licenses l
        LEFT JOIN stores s ON l.store_id = s.id
        ORDER BY l.created_at DESC
      `).all();
      return { data: localLic, error: null };
    } catch (error) {
      return { data: [], error };
    }
  },

  createLicense: async (data) => {
    try {
      const id = data.id || uuidv4();
      const payload = {
        id,
        store_id: data.store_id,
        license_key: data.license_key,
        device_id: data.device_id || null,
        device_name: data.device_name || null,
        device_model: data.device_model || null,
        is_active: data.is_active !== undefined ? Boolean(data.is_active) : true,
      };

      const fullPayload = {
        ...payload,
        buyer_name: data.buyer_name || null,
        buyer_phone: data.buyer_phone || null,
        buyer_email: data.buyer_email || null,
        buyer_initial_password: data.buyer_initial_password || null,
        shopee_order_id: data.shopee_order_id || null,
        plan_type: data.plan_type || "enterprise_lifetime",
        expires_at: data.expires_at || null,
        notes: data.notes || null,
      };

      // 1. Insert to Supabase Cloud (fallback to core columns if buyer columns not in Supabase yet)
      let { data: cloudLic, error: cloudErr } = await supabase
        .from("device_licenses")
        .insert(fullPayload)
        .select("*, stores(*)")
        .single();

      if (cloudErr) {
        const retry = await supabase
          .from("device_licenses")
          .insert(payload)
          .select("*, stores(*)")
          .single();
        cloudLic = retry.data;
        cloudErr = retry.error;
      }

      // 2. Mirror to local SQLite
      try {
        db.prepare(`
          INSERT INTO device_licenses (
            id, store_id, license_key, device_id, device_name, device_model,
            buyer_name, buyer_phone, buyer_email, buyer_initial_password, shopee_order_id,
            plan_type, expires_at, notes, is_active
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          data.store_id,
          data.license_key,
          data.device_id || null,
          data.device_name || null,
          data.device_model || null,
          data.buyer_name || null,
          data.buyer_phone || null,
          data.buyer_email || null,
          data.buyer_initial_password || null,
          data.shopee_order_id || null,
          data.plan_type || "enterprise_lifetime",
          data.expires_at || null,
          data.notes || null,
          data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1
        );
      } catch (e) {}

      if (!cloudErr && cloudLic) {
        return { data: cloudLic, error: null };
      }

      const localCreated = db.prepare("SELECT * FROM device_licenses WHERE id = ?").get(id);
      if (localCreated) {
        localCreated.stores = db.prepare("SELECT * FROM stores WHERE id = ?").get(localCreated.store_id);
        return { data: localCreated, error: null };
      }

      return { data: fullPayload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getStoreLicenses: async (storeId) => {
    try {
      // 1. Query Supabase
      const { data: licenses, error } = await supabase
        .from("device_licenses")
        .select("*")
        .eq("store_id", storeId)
        .order("created_at", { ascending: true });

      if (!error && licenses) {
        return { data: licenses, error: null };
      }

      // 2. Local fallback
      const localLic = db.prepare("SELECT * FROM device_licenses WHERE store_id = ? ORDER BY created_at ASC").all(storeId);
      return { data: localLic, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  findById: async (id) => {
    try {
      const { data: license, error } = await supabase
        .from("device_licenses")
        .select("*, stores(*)")
        .eq("id", id)
        .maybeSingle();

      if (!error && license) {
        return { data: license, error: null };
      }

      const localLic = db.prepare("SELECT * FROM device_licenses WHERE id = ?").get(id);
      if (localLic) {
        localLic.stores = db.prepare("SELECT * FROM stores WHERE id = ?").get(localLic.store_id);
        return { data: localLic, error: null };
      }

      return { data: null, error: error || null };
    } catch (error) {
      return { data: null, error };
    }
  },

  findByKey: async (licenseKey) => {
    try {
      // 1. Query Supabase Cloud
      const { data: license, error } = await supabase
        .from("device_licenses")
        .select("*, stores(*)")
        .eq("license_key", licenseKey)
        .maybeSingle();

      if (!error && license) {
        return { data: license, error: null };
      }

      // 2. Local fallback
      const localLic = db.prepare("SELECT * FROM device_licenses WHERE license_key = ?").get(licenseKey);
      if (localLic) {
        localLic.stores = db.prepare("SELECT * FROM stores WHERE id = ?").get(localLic.store_id);
        return { data: localLic, error: null };
      }

      return { data: null, error: error || null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updateLicense: async (id, updateData) => {
    try {
      // 1. Update Supabase Cloud
      const cleanUpdate = {
        ...updateData,
        updated_at: new Date().toISOString(),
      };
      if (cleanUpdate.is_active !== undefined) {
        cleanUpdate.is_active = Boolean(cleanUpdate.is_active);
      }

      let { data: updated, error } = await supabase
        .from("device_licenses")
        .update(cleanUpdate)
        .eq("id", id)
        .select("*, stores(*)")
        .single();

      // Fallback retry ke kolom inti hanya jika error berasal dari kolom skema (bukan jaringan/offline)
      if (error && error.code !== "SUPABASE_OFFLINE" && !error.message?.includes("fetch")) {
        const coreKeys = [
          "device_id",
          "device_name",
          "device_model",
          "is_active",
          "activated_at",
          "last_sync_at",
          "deactivation_count",
          "updated_at",
        ];
        const coreUpdate = {};
        coreKeys.forEach((k) => {
          if (cleanUpdate[k] !== undefined) coreUpdate[k] = cleanUpdate[k];
        });
        if (Object.keys(coreUpdate).length > 0) {
          const retry = await supabase
            .from("device_licenses")
            .update(coreUpdate)
            .eq("id", id)
            .select("*, stores(*)")
            .single();
          updated = retry.data;
          error = retry.error;
        }
      }

      // 2. Local SQLite
      let localUpdated = null;
      try {
        const sqliteData = { ...updateData };
        if (sqliteData.is_active !== undefined) {
          sqliteData.is_active = sqliteData.is_active ? 1 : 0;
        }
        const keys = Object.keys(sqliteData);
        if (keys.length > 0) {
          const setClause = keys.map((k) => `${k} = ?`).join(", ");
          const values = Object.values(sqliteData);
          values.push(id);
          db.prepare(`UPDATE device_licenses SET ${setClause} WHERE id = ?`).run(...values);
        }
        localUpdated = db.prepare("SELECT * FROM device_licenses WHERE id = ?").get(id);
        if (localUpdated) {
          localUpdated.stores = db.prepare("SELECT * FROM stores WHERE id = ?").get(localUpdated.store_id);
        }
      } catch (e) {}

      if (!error && updated) {
        return { data: updated, error: null };
      }

      if (localUpdated) {
        return { data: localUpdated, error: null };
      }

      return { data: null, error: error || new Error("Lisensi tidak ditemukan untuk diperbarui") };
    } catch (error) {
      return { data: null, error };
    }
  },

  deleteLicense: async (id) => {
    try {
      await supabase.from("device_licenses").delete().eq("id", id);
      try {
        db.prepare("DELETE FROM device_licenses WHERE id = ?").run(id);
      } catch (e) {}
      return { data: true, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
