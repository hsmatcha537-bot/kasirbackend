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
        const formatted = licenses.map((l) => ({
          ...l,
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

      // 1. Insert to Supabase Cloud
      const { data: cloudLic, error: cloudErr } = await supabase
        .from("device_licenses")
        .insert(payload)
        .select("*, stores(*)")
        .single();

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

      return { data: payload, error: null };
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
      // remove fields that don't belong to Supabase schema if any
      delete cleanUpdate.buyer_name;
      delete cleanUpdate.buyer_phone;
      delete cleanUpdate.buyer_email;
      delete cleanUpdate.buyer_initial_password;
      delete cleanUpdate.shopee_order_id;
      delete cleanUpdate.plan_type;
      delete cleanUpdate.expires_at;
      delete cleanUpdate.notes;

      const { data: updated, error } = await supabase
        .from("device_licenses")
        .update(cleanUpdate)
        .eq("id", id)
        .select("*, stores(*)")
        .single();

      // 2. Local SQLite
      try {
        const keys = Object.keys(updateData);
        const setClause = keys.map((k) => `${k} = ?`).join(", ");
        const values = Object.values(updateData);
        values.push(id);
        db.prepare(`UPDATE device_licenses SET ${setClause} WHERE id = ?`).run(...values);
      } catch (e) {}

      if (!error && updated) {
        return { data: updated, error: null };
      }

      return { data: updated, error: null };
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
