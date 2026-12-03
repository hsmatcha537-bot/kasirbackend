const supplierModel = require("../models/supplier");
const productModel = require("../models/product");
const { generatePoNumber } = require("../utils/generateKeys");
const wrapper = require("../utils/wrapper");

module.exports = {
  getSuppliers: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data, error } = await supplierModel.getSuppliers(storeId);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Daftar supplier", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  createSupplier: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { name, contactPerson, phone, email, address, bankDetails } = req.body;
      if (!name) return wrapper.response(res, 400, "Nama supplier wajib diisi");

      const { data, error } = await supplierModel.createSupplier({
        store_id: storeId,
        name,
        contact_person: contactPerson || null,
        phone: phone || null,
        email: email || null,
        address: address || null,
        bank_details: bankDetails || null,
      });

      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 201, "Supplier berhasil ditambahkan", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  createPurchaseOrder: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const userId = req.user.userId;
      const { supplierId, items = [], totalAmount, notes } = req.body;

      if (!supplierId || !items || items.length === 0) {
        return wrapper.response(res, 400, "Supplier dan item pembelian wajib diisi");
      }

      const poNumber = generatePoNumber("PO-SUP");

      const { data, error } = await supplierModel.createPurchaseOrder({
        store_id: storeId,
        supplier_id: supplierId,
        po_number: poNumber,
        total_amount: Number(totalAmount || 0),
        status: "ordered",
        payment_status: "unpaid",
        items,
        ordered_date: new Date().toISOString().slice(0, 10),
        notes: notes || "",
        created_by: userId,
      });

      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 201, "Purchase Order supplier berhasil dibuat", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getPurchaseOrders: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data, error } = await supplierModel.getPurchaseOrders(storeId);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Daftar PO pembelian supplier", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  receivePurchaseOrder: async (req, res) => {
    try {
      const { id } = req.params;
      const storeId = req.user.storeId;
      const userId = req.user.userId;

      const { data: po, error } = await supplierModel.getPoById(id, storeId);
      if (error || !po) return wrapper.response(res, 404, "PO tidak ditemukan");

      if (po.status === "received") {
        return wrapper.response(res, 400, "PO ini sudah diterima sebelumnya.");
      }

      // Add received items to stock
      for (const item of po.items || []) {
        if (item.variantId) {
          const { data: prod } = await productModel.getProductById(item.productId, storeId);
          const variant = prod?.product_variants?.find((v) => v.id === item.variantId);
          if (variant) {
            const currentStock = Number(variant.stock || 0);
            const receivedQty = Number(item.qty || 1);
            const newStock = currentStock + receivedQty;

            await productModel.updateVariant(variant.id, { stock: newStock });

            await productModel.recordStockMutation({
              store_id: storeId,
              product_id: item.productId,
              variant_id: item.variantId,
              type: "in",
              qty: receivedQty,
              previous_stock: currentStock,
              current_stock: newStock,
              reference_id: po.po_number,
              notes: `Penerimaan barang dari PO ${po.po_number}`,
              created_by: userId,
            });
          }
        }
      }

      const { data: updated } = await supplierModel.updatePoStatus(id, storeId, {
        status: "received",
        received_date: new Date().toISOString().slice(0, 10),
      });

      return wrapper.response(res, 200, "Barang PO berhasil diterima dan stok toko bertambah!", updated);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },
};
