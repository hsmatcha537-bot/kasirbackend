const productModel = require("../models/product");
const wrapper = require("../utils/wrapper");

module.exports = {
  // Categories
  getCategories: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data, error } = await productModel.getCategories(storeId);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Berhasil mengambil kategori produk", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  createCategory: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { name, icon } = req.body;
      if (!name) return wrapper.response(res, 400, "Nama kategori wajib diisi");

      const { data, error } = await productModel.createCategory({ store_id: storeId, name, icon });
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 201, "Kategori berhasil dibuat", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  // Products
  getAllProducts: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      let { page = 1, limit = 20, search = "", categoryId = "" } = req.query;
      page = Math.max(1, parseInt(page, 10));
      limit = Math.max(1, parseInt(limit, 10));
      const offset = (page - 1) * limit;

      const totalData = await productModel.getCountProducts(storeId, search);
      const totalPage = Math.ceil(totalData / limit);

      const { data, error } = await productModel.getAllProducts(storeId, offset, limit, search, categoryId);
      if (error) return wrapper.response(res, 400, error.message);

      const pagination = { page, totalPage, limit, totalData };
      return wrapper.response(res, 200, "Berhasil mengambil data produk", data, pagination);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getProductById: async (req, res) => {
    try {
      const { id } = req.params;
      const storeId = req.user.storeId;
      const { data, error } = await productModel.getProductById(id, storeId);
      if (error || !data) return wrapper.response(res, 404, "Produk tidak ditemukan");
      return wrapper.response(res, 200, "Detail produk", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  createProduct: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const {
        categoryId,
        name,
        barcode,
        sku,
        description,
        imageUrl,
        unit = "pcs",
        allowDecimal = false,
        trackStock = true,
        minStockAlert = 5,
        variants = [],
        units = [],
        priceTiers = [],
      } = req.body;

      if (!name) return wrapper.response(res, 400, "Nama produk wajib diisi");

      // 1. Create product
      const { data: product, error: prodError } = await productModel.createProduct({
        store_id: storeId,
        category_id: categoryId || null,
        name,
        barcode: barcode || null,
        sku: sku || null,
        description: description || null,
        image_url: imageUrl || null,
        unit,
        allow_decimal: !!allowDecimal,
        track_stock: trackStock !== undefined ? !!trackStock : true,
        min_stock_alert: minStockAlert || 5,
      });

      if (prodError || !product) {
        return wrapper.response(res, 400, "Gagal membuat produk: " + prodError?.message);
      }

      // 2. Create variants (if supplied, or default 1 variant)
      const createdVariants = [];
      if (variants && variants.length > 0) {
        for (const v of variants) {
          const { data: newV } = await productModel.createVariant({
            product_id: product.id,
            store_id: storeId,
            name: v.name || "Default",
            sku: v.sku || null,
            barcode: v.barcode || null,
            purchase_price: v.purchasePrice || 0,
            selling_price: v.sellingPrice || 0,
            stock: v.stock || 0,
          });
          if (newV) createdVariants.push(newV);

          // Initial stock mutation if stock > 0
          if (v.stock > 0) {
            await productModel.recordStockMutation({
              store_id: storeId,
              product_id: product.id,
              variant_id: newV?.id,
              type: "in",
              qty: v.stock,
              previous_stock: 0,
              current_stock: v.stock,
              notes: "Stok awal produk baru",
              created_by: req.user.userId,
            });
          }
        }
      } else {
        // Create 1 standard variant
        const { data: defaultVariant } = await productModel.createVariant({
          product_id: product.id,
          store_id: storeId,
          name: "Standar",
          barcode: barcode || null,
          sku: sku || null,
          purchase_price: req.body.purchasePrice || 0,
          selling_price: req.body.sellingPrice || 0,
          stock: req.body.stock || 0,
        });
        if (defaultVariant) createdVariants.push(defaultVariant);
      }

      // 3. Create Multi-units (e.g. 1 Lusin = 12 pcs)
      if (units && units.length > 0) {
        for (const u of units) {
          await productModel.createUnit({
            product_id: product.id,
            unit_name: u.unitName,
            conversion_rate: u.conversionRate || 1,
            selling_price: u.sellingPrice,
            barcode: u.barcode || null,
          });
        }
      }

      // 4. Create Price Tiers (Grosir)
      if (priceTiers && priceTiers.length > 0) {
        for (const pt of priceTiers) {
          await productModel.createPriceTier({
            product_id: product.id,
            variant_id: pt.variantId || createdVariants[0]?.id,
            min_qty: pt.minQty,
            price: pt.price,
          });
        }
      }

      return wrapper.response(res, 201, "Produk dan varian berhasil dibuat", {
        ...product,
        variants: createdVariants,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  updateProduct: async (req, res) => {
    try {
      const { id } = req.params;
      const storeId = req.user.storeId;
      const updateData = req.body;

      const { data, error } = await productModel.updateProduct(id, storeId, updateData);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Produk berhasil diperbarui", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  deleteProduct: async (req, res) => {
    try {
      const { id } = req.params;
      const storeId = req.user.storeId;
      const { error } = await productModel.deleteProduct(id, storeId);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Produk berhasil dihapus");
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  // Stock Adjustments / Mutations
  adjustStock: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { productId, variantId, qty, type, notes } = req.body;

      if (!productId || !variantId || qty === undefined || !type) {
        return wrapper.response(res, 400, "Product ID, Variant ID, Qty, dan Type mutasi wajib diisi");
      }

      const { data: product } = await productModel.getProductById(productId, storeId);
      const variant = product?.product_variants?.find((v) => v.id === variantId);
      if (!variant) {
        return wrapper.response(res, 404, "Varian produk tidak ditemukan");
      }

      const prevStock = Number(variant.stock || 0);
      let newStock = prevStock;

      if (type === "in" || type === "return") {
        newStock += Number(qty);
      } else if (type === "out" || type === "sale") {
        newStock -= Number(qty);
      } else if (type === "adjustment") {
        newStock = Number(qty); // Penyesuaian fisik opname
      }

      // Update variant stock
      await productModel.updateVariant(variantId, { stock: newStock });

      // Record mutation log
      const { data: mutationRecord } = await productModel.recordStockMutation({
        store_id: storeId,
        product_id: productId,
        variant_id: variantId,
        type,
        qty: Number(qty),
        previous_stock: prevStock,
        current_stock: newStock,
        notes: notes || "Penyesuaian stok manual",
        created_by: req.user.userId,
      });

      return wrapper.response(res, 200, "Penyesuaian stok berhasil", mutationRecord);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getStockMutations: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { productId } = req.query;
      const { data, error } = await productModel.getStockMutations(storeId, productId);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Riwayat mutasi stok keluar-masuk", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getExpiringBatches: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { days = 30 } = req.query;
      const { data, error } = await productModel.getExpiringBatches(storeId, parseInt(days, 10));
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Peringatan batch produk mendekati kadaluarsa", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },
};
