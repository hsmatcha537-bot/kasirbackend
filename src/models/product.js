const supabase = require("../config/supabase");
const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  // Categories
  getCategories: async (storeId) => {
    try {
      const { data: cloudCats, error } = await supabase
        .from("categories")
        .select("*")
        .eq("store_id", storeId)
        .order("name", { ascending: true });

      if (!error && cloudCats) {
        return { data: cloudCats, error: null };
      }

      const categories = db.prepare("SELECT * FROM categories WHERE store_id = ? ORDER BY name ASC").all(storeId);
      return { data: categories, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createCategory: async (data) => {
    try {
      const id = data.id || uuidv4();
      const payload = {
        id,
        store_id: data.store_id,
        name: data.name,
        icon: data.icon || null,
      };

      const { data: cloudCat, error } = await supabase
        .from("categories")
        .insert(payload)
        .select()
        .single();

      try {
        db.prepare("INSERT INTO categories (id, store_id, name, icon) VALUES (?, ?, ?, ?)").run(
          id,
          data.store_id,
          data.name,
          data.icon || null
        );
      } catch (e) {}

      if (!error && cloudCat) {
        return { data: cloudCat, error: null };
      }

      const cat = db.prepare("SELECT * FROM categories WHERE id = ?").get(id);
      return { data: cat || payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Products
  getCountProducts: async (storeId, search = "") => {
    try {
      let query = supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("store_id", storeId);

      if (search) {
        query = query.or(`name.ilike.%${search}%,barcode.ilike.%${search}%,sku.ilike.%${search}%`);
      }

      const { count, error } = await query;
      if (!error && typeof count === "number") {
        return count;
      }

      let sqlQuery = "SELECT count(*) as count FROM products WHERE store_id = ?";
      const params = [storeId];
      if (search) {
        sqlQuery += " AND (name LIKE ? OR barcode LIKE ? OR sku LIKE ?)";
        const s = `%${search}%`;
        params.push(s, s, s);
      }
      const res = db.prepare(sqlQuery).get(...params);
      return res.count || 0;
    } catch (error) {
      return 0;
    }
  },

  getAllProducts: async (storeId, offset = 0, limit = 20, search = "", categoryId = "") => {
    try {
      let query = supabase
        .from("products")
        .select("*, categories(id, name), product_variants(*), product_units(*), product_price_tiers(*)")
        .eq("store_id", storeId)
        .order("created_at", { ascending: false })
        .range(offset, offset + limit - 1);

      if (search) {
        query = query.or(`name.ilike.%${search}%,barcode.ilike.%${search}%,sku.ilike.%${search}%`);
      }
      if (categoryId) {
        query = query.eq("category_id", categoryId);
      }

      const { data: cloudProducts, error } = await query;
      if (!error && cloudProducts) {
        return { data: cloudProducts, error: null };
      }

      let sqlQuery = "SELECT * FROM products WHERE store_id = ?";
      const params = [storeId];
      if (search) {
        sqlQuery += " AND (name LIKE ? OR barcode LIKE ? OR sku LIKE ?)";
        const s = `%${search}%`;
        params.push(s, s, s);
      }
      if (categoryId) {
        sqlQuery += " AND category_id = ?";
        params.push(categoryId);
      }
      sqlQuery += " ORDER BY created_at DESC LIMIT ? OFFSET ?";
      params.push(limit, offset);

      const products = db.prepare(sqlQuery).all(...params);
      products.forEach((p) => {
        p.categories = p.category_id ? db.prepare("SELECT id, name FROM categories WHERE id = ?").get(p.category_id) : null;
        p.product_variants = db.prepare("SELECT * FROM product_variants WHERE product_id = ?").all(p.id);
        p.product_units = db.prepare("SELECT * FROM product_units WHERE product_id = ?").all(p.id);
        p.product_price_tiers = db.prepare("SELECT * FROM product_price_tiers WHERE product_id = ?").all(p.id);
      });
      return { data: products, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getProductById: async (id, storeId) => {
    try {
      const { data: cloudProduct, error } = await supabase
        .from("products")
        .select("*, categories(id, name), product_variants(*), product_units(*), product_price_tiers(*), product_batches(*), product_serials(*)")
        .eq("id", id)
        .eq("store_id", storeId)
        .maybeSingle();

      if (!error && cloudProduct) {
        return { data: cloudProduct, error: null };
      }

      const product = db.prepare("SELECT * FROM products WHERE id = ? AND store_id = ?").get(id, storeId);
      if (!product) return { data: null, error: null };
      product.categories = product.category_id ? db.prepare("SELECT id, name FROM categories WHERE id = ?").get(product.category_id) : null;
      product.product_variants = db.prepare("SELECT * FROM product_variants WHERE product_id = ?").all(id);
      product.product_units = db.prepare("SELECT * FROM product_units WHERE product_id = ?").all(id);
      product.product_price_tiers = db.prepare("SELECT * FROM product_price_tiers WHERE product_id = ?").all(id);
      product.product_batches = db.prepare("SELECT * FROM product_batches WHERE product_id = ?").all(id);
      product.product_serials = db.prepare("SELECT * FROM product_serials WHERE product_id = ?").all(id);
      return { data: product, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createProduct: async (productData) => {
    try {
      const id = productData.id || uuidv4();
      const payload = {
        id,
        store_id: productData.store_id,
        category_id: productData.category_id || null,
        name: productData.name,
        barcode: productData.barcode || null,
        sku: productData.sku || null,
        description: productData.description || null,
        image_url: productData.image_url || null,
        unit: productData.unit || "pcs",
        allow_decimal: Boolean(productData.allow_decimal),
        track_stock: productData.track_stock !== undefined ? Boolean(productData.track_stock) : true,
        min_stock_alert: productData.min_stock_alert || 5.0,
      };

      const { data: cloudProd, error } = await supabase
        .from("products")
        .insert(payload)
        .select()
        .single();

      try {
        db.prepare(`
          INSERT INTO products (id, store_id, category_id, name, barcode, sku, description, image_url, unit, allow_decimal, track_stock, min_stock_alert)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          payload.store_id,
          payload.category_id,
          payload.name,
          payload.barcode,
          payload.sku,
          payload.description,
          payload.image_url,
          payload.unit,
          payload.allow_decimal ? 1 : 0,
          payload.track_stock ? 1 : 0,
          payload.min_stock_alert
        );
      } catch (e) {}

      if (!error && cloudProd) {
        return { data: cloudProd, error: null };
      }

      const prod = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
      return { data: prod || payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updateProduct: async (id, storeId, updateData) => {
    try {
      const { data: cloudUpdated, error } = await supabase
        .from("products")
        .update({ ...updateData, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("store_id", storeId)
        .select()
        .single();

      let localUpdated = null;
      try {
        const keys = Object.keys(updateData);
        if (keys.length > 0) {
          const setClause = keys.map((k) => `${k} = ?`).join(", ");
          const values = Object.values(updateData);
          values.push(id, storeId);
          db.prepare(`UPDATE products SET ${setClause} WHERE id = ? AND store_id = ?`).run(...values);
        }
        localUpdated = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
      } catch (e) {}

      if (!error && cloudUpdated) {
        return { data: cloudUpdated, error: null };
      }
      return { data: localUpdated, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  deleteProduct: async (id, storeId) => {
    try {
      await supabase.from("products").delete().eq("id", id).eq("store_id", storeId);
      try {
        db.prepare("DELETE FROM products WHERE id = ? AND store_id = ?").run(id, storeId);
      } catch (e) {}
      return { error: null };
    } catch (error) {
      return { error };
    }
  },

  // Variants
  createVariant: async (variantData) => {
    try {
      const id = variantData.id || uuidv4();
      const payload = {
        id,
        product_id: variantData.product_id,
        store_id: variantData.store_id,
        name: variantData.name,
        sku: variantData.sku || null,
        barcode: variantData.barcode || null,
        purchase_price: variantData.purchase_price || 0,
        selling_price: variantData.selling_price || 0,
        stock: variantData.stock || 0,
      };

      const { data: cloudVariant, error } = await supabase
        .from("product_variants")
        .insert(payload)
        .select()
        .single();

      try {
        db.prepare(`
          INSERT INTO product_variants (id, product_id, store_id, name, sku, barcode, purchase_price, selling_price, stock)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          payload.product_id,
          payload.store_id,
          payload.name,
          payload.sku,
          payload.barcode,
          payload.purchase_price,
          payload.selling_price,
          payload.stock
        );
      } catch (e) {}

      if (!error && cloudVariant) {
        return { data: cloudVariant, error: null };
      }

      const variant = db.prepare("SELECT * FROM product_variants WHERE id = ?").get(id);
      return { data: variant || payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updateVariant: async (id, updateData) => {
    try {
      const { data: cloudVariant, error } = await supabase
        .from("product_variants")
        .update({ ...updateData, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();

      let localVariant = null;
      try {
        const keys = Object.keys(updateData);
        if (keys.length > 0) {
          const setClause = keys.map((k) => `${k} = ?`).join(", ");
          const values = Object.values(updateData);
          values.push(id);
          db.prepare(`UPDATE product_variants SET ${setClause} WHERE id = ?`).run(...values);
        }
        localVariant = db.prepare("SELECT * FROM product_variants WHERE id = ?").get(id);
      } catch (e) {}

      if (!error && cloudVariant) {
        return { data: cloudVariant, error: null };
      }
      return { data: localVariant, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Units
  createUnit: async (unitData) => {
    try {
      const id = unitData.id || uuidv4();
      const payload = {
        id,
        product_id: unitData.product_id,
        unit_name: unitData.unit_name,
        conversion_rate: unitData.conversion_rate || 1,
        selling_price: unitData.selling_price || 0,
        barcode: unitData.barcode || null,
      };
      await supabase.from("product_units").insert(payload);
      try {
        db.prepare(`
          INSERT INTO product_units (id, product_id, unit_name, conversion_rate, selling_price, barcode)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(id, payload.product_id, payload.unit_name, payload.conversion_rate, payload.selling_price, payload.barcode);
      } catch (e) {}
      return { data: payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Price Tiers
  createPriceTier: async (tierData) => {
    try {
      const id = tierData.id || uuidv4();
      const payload = {
        id,
        product_id: tierData.product_id,
        variant_id: tierData.variant_id || null,
        min_qty: tierData.min_qty,
        price: tierData.price,
      };
      await supabase.from("product_price_tiers").insert(payload);
      try {
        db.prepare(`
          INSERT INTO product_price_tiers (id, product_id, variant_id, min_qty, price)
          VALUES (?, ?, ?, ?, ?)
        `).run(id, payload.product_id, payload.variant_id, payload.min_qty, payload.price);
      } catch (e) {}
      return { data: payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Batches
  createBatch: async (batchData) => {
    try {
      const id = batchData.id || uuidv4();
      const payload = {
        id,
        product_id: batchData.product_id,
        variant_id: batchData.variant_id || null,
        batch_number: batchData.batch_number,
        expired_date: batchData.expired_date,
        cost_price: batchData.cost_price || 0,
        initial_qty: batchData.initial_qty,
        current_qty: batchData.current_qty,
      };
      const { data: cloudBatch, error } = await supabase.from("product_batches").insert(payload).select().single();
      try {
        db.prepare(`
          INSERT INTO product_batches (id, product_id, variant_id, batch_number, expired_date, cost_price, initial_qty, current_qty)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, payload.product_id, payload.variant_id, payload.batch_number, payload.expired_date, payload.cost_price, payload.initial_qty, payload.current_qty);
      } catch (e) {}
      if (!error && cloudBatch) return { data: cloudBatch, error: null };
      const batch = db.prepare("SELECT * FROM product_batches WHERE id = ?").get(id);
      return { data: batch || payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getExpiringBatches: async (storeId, daysThreshold = 30) => {
    try {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + daysThreshold);
      const targetDateStr = targetDate.toISOString().slice(0, 10);
      const batches = db.prepare(`
        SELECT b.*, p.name as product_name, v.name as variant_name
        FROM product_batches b
        JOIN products p ON b.product_id = p.id
        LEFT JOIN product_variants v ON b.variant_id = v.id
        WHERE p.store_id = ? AND b.expired_date <= ? AND b.current_qty > 0
        ORDER BY b.expired_date ASC
      `).all(storeId, targetDateStr);
      return { data: batches, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Stock Mutations
  recordStockMutation: async (mutationData) => {
    try {
      const id = mutationData.id || uuidv4();
      const payload = {
        id,
        store_id: mutationData.store_id,
        product_id: mutationData.product_id,
        variant_id: mutationData.variant_id || null,
        batch_id: mutationData.batch_id || null,
        type: mutationData.type,
        qty: mutationData.qty,
        previous_stock: mutationData.previous_stock,
        current_stock: mutationData.current_stock,
        reference_id: mutationData.reference_id || null,
        notes: mutationData.notes || null,
        created_by: mutationData.created_by || null,
      };
      const { data: cloudMut, error } = await supabase.from("stock_mutations").insert(payload).select().single();
      try {
        db.prepare(`
          INSERT INTO stock_mutations (id, store_id, product_id, variant_id, batch_id, type, qty, previous_stock, current_stock, reference_id, notes, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          payload.store_id,
          payload.product_id,
          payload.variant_id,
          payload.batch_id,
          payload.type,
          payload.qty,
          payload.previous_stock,
          payload.current_stock,
          payload.reference_id,
          payload.notes,
          payload.created_by
        );
      } catch (e) {}
      if (!error && cloudMut) return { data: cloudMut, error: null };
      const mut = db.prepare("SELECT * FROM stock_mutations WHERE id = ?").get(id);
      return { data: mut || payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getStockMutations: async (storeId, productId = null, limit = 50) => {
    try {
      let query = supabase
        .from("stock_mutations")
        .select("*, products(name), product_variants(name), users(name)")
        .eq("store_id", storeId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (productId) {
        query = query.eq("product_id", productId);
      }
      const { data: cloudMuts, error } = await query;
      if (!error && cloudMuts) {
        const formatted = cloudMuts.map((m) => ({
          ...m,
          product_name: m.products?.name,
          variant_name: m.product_variants?.name,
          user_name: m.users?.name,
        }));
        return { data: formatted, error: null };
      }

      let sqlQuery = `
        SELECT m.*, p.name as product_name, v.name as variant_name, u.name as user_name
        FROM stock_mutations m
        LEFT JOIN products p ON m.product_id = p.id
        LEFT JOIN product_variants v ON m.variant_id = v.id
        LEFT JOIN users u ON m.created_by = u.id
        WHERE m.store_id = ?
      `;
      const params = [storeId];
      if (productId) {
        sqlQuery += " AND m.product_id = ?";
        params.push(productId);
      }
      sqlQuery += " ORDER BY m.created_at DESC LIMIT ?";
      params.push(limit);
      const mutations = db.prepare(sqlQuery).all(...params);
      return { data: mutations, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
