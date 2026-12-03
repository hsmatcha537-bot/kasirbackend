const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  // Categories
  getCategories: async (storeId) => {
    try {
      const categories = db.prepare("SELECT * FROM categories WHERE store_id = ? ORDER BY name ASC").all(storeId);
      return { data: categories, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createCategory: async (data) => {
    try {
      const id = data.id || uuidv4();
      db.prepare("INSERT INTO categories (id, store_id, name, icon) VALUES (?, ?, ?, ?)").run(
        id,
        data.store_id,
        data.name,
        data.icon || null
      );
      const cat = db.prepare("SELECT * FROM categories WHERE id = ?").get(id);
      return { data: cat, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Products
  getCountProducts: async (storeId, search = "") => {
    try {
      let query = "SELECT count(*) as count FROM products WHERE store_id = ?";
      const params = [storeId];
      if (search) {
        query += " AND (name LIKE ? OR barcode LIKE ? OR sku LIKE ?)";
        const s = `%${search}%`;
        params.push(s, s, s);
      }
      const res = db.prepare(query).get(...params);
      return res.count || 0;
    } catch (error) {
      return 0;
    }
  },

  getAllProducts: async (storeId, offset = 0, limit = 20, search = "", categoryId = "") => {
    try {
      let query = "SELECT * FROM products WHERE store_id = ?";
      const params = [storeId];
      if (search) {
        query += " AND (name LIKE ? OR barcode LIKE ? OR sku LIKE ?)";
        const s = `%${search}%`;
        params.push(s, s, s);
      }
      if (categoryId) {
        query += " AND category_id = ?";
        params.push(categoryId);
      }
      query += " ORDER BY created_at DESC LIMIT ? OFFSET ?";
      params.push(limit, offset);

      const products = db.prepare(query).all(...params);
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
      db.prepare(`
        INSERT INTO products (id, store_id, category_id, name, barcode, sku, description, image_url, unit, allow_decimal, track_stock, min_stock_alert)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        productData.store_id,
        productData.category_id || null,
        productData.name,
        productData.barcode || null,
        productData.sku || null,
        productData.description || null,
        productData.image_url || null,
        productData.unit || "pcs",
        productData.allow_decimal ? 1 : 0,
        productData.track_stock !== undefined ? (productData.track_stock ? 1 : 0) : 1,
        productData.min_stock_alert || 5.00
      );
      const prod = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
      return { data: prod, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updateProduct: async (id, storeId, updateData) => {
    try {
      const keys = Object.keys(updateData);
      const setClause = keys.map((k) => `${k} = ?`).join(", ");
      const values = Object.values(updateData);
      values.push(id, storeId);
      db.prepare(`UPDATE products SET ${setClause} WHERE id = ? AND store_id = ?`).run(...values);
      const updated = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
      return { data: updated, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  deleteProduct: async (id, storeId) => {
    try {
      db.prepare("DELETE FROM products WHERE id = ? AND store_id = ?").run(id, storeId);
      return { error: null };
    } catch (error) {
      return { error };
    }
  },

  // Variants
  createVariant: async (variantData) => {
    try {
      const id = variantData.id || uuidv4();
      db.prepare(`
        INSERT INTO product_variants (id, product_id, store_id, name, sku, barcode, purchase_price, selling_price, stock)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        variantData.product_id,
        variantData.store_id,
        variantData.name,
        variantData.sku || null,
        variantData.barcode || null,
        variantData.purchase_price || 0,
        variantData.selling_price || 0,
        variantData.stock || 0
      );
      const variant = db.prepare("SELECT * FROM product_variants WHERE id = ?").get(id);
      return { data: variant, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  updateVariant: async (id, updateData) => {
    try {
      const keys = Object.keys(updateData);
      const setClause = keys.map((k) => `${k} = ?`).join(", ");
      const values = Object.values(updateData);
      values.push(id);
      db.prepare(`UPDATE product_variants SET ${setClause} WHERE id = ?`).run(...values);
      const variant = db.prepare("SELECT * FROM product_variants WHERE id = ?").get(id);
      return { data: variant, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Units
  createUnit: async (unitData) => {
    try {
      const id = unitData.id || uuidv4();
      db.prepare(`
        INSERT INTO product_units (id, product_id, unit_name, conversion_rate, selling_price, barcode)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        id,
        unitData.product_id,
        unitData.unit_name,
        unitData.conversion_rate || 1,
        unitData.selling_price || 0,
        unitData.barcode || null
      );
      return { data: { id, ...unitData }, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Price Tiers
  createPriceTier: async (tierData) => {
    try {
      const id = tierData.id || uuidv4();
      db.prepare(`
        INSERT INTO product_price_tiers (id, product_id, variant_id, min_qty, price)
        VALUES (?, ?, ?, ?, ?)
      `).run(id, tierData.product_id, tierData.variant_id || null, tierData.min_qty, tierData.price);
      return { data: { id, ...tierData }, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Batches
  createBatch: async (batchData) => {
    try {
      const id = batchData.id || uuidv4();
      db.prepare(`
        INSERT INTO product_batches (id, product_id, variant_id, batch_number, expired_date, cost_price, initial_qty, current_qty)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        batchData.product_id,
        batchData.variant_id || null,
        batchData.batch_number,
        batchData.expired_date,
        batchData.cost_price || 0,
        batchData.initial_qty,
        batchData.current_qty
      );
      const batch = db.prepare("SELECT * FROM product_batches WHERE id = ?").get(id);
      return { data: batch, error: null };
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
      db.prepare(`
        INSERT INTO stock_mutations (id, store_id, product_id, variant_id, batch_id, type, qty, previous_stock, current_stock, reference_id, notes, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        mutationData.store_id,
        mutationData.product_id,
        mutationData.variant_id || null,
        mutationData.batch_id || null,
        mutationData.type,
        mutationData.qty,
        mutationData.previous_stock,
        mutationData.current_stock,
        mutationData.reference_id || null,
        mutationData.notes || null,
        mutationData.created_by || null
      );
      const mut = db.prepare("SELECT * FROM stock_mutations WHERE id = ?").get(id);
      return { data: mut, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getStockMutations: async (storeId, productId = null, limit = 50) => {
    try {
      let query = `
        SELECT m.*, p.name as product_name, v.name as variant_name, u.name as user_name
        FROM stock_mutations m
        LEFT JOIN products p ON m.product_id = p.id
        LEFT JOIN product_variants v ON m.variant_id = v.id
        LEFT JOIN users u ON m.created_by = u.id
        WHERE m.store_id = ?
      `;
      const params = [storeId];
      if (productId) {
        query += " AND m.product_id = ?";
        params.push(productId);
      }
      query += " ORDER BY m.created_at DESC LIMIT ?";
      params.push(limit);
      const mutations = db.prepare(query).all(...params);
      return { data: mutations, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
