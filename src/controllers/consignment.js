const consignmentModel = require("../models/consignment");
const productModel = require("../models/product");
const { generatePoNumber } = require("../utils/generateKeys");
const wrapper = require("../utils/wrapper");

module.exports = {
  getConsignments: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data, error } = await consignmentModel.getConsignments(storeId);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Daftar konsinyasi titip-jual", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  createConsignment: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { supplierId, items = [], startDate, endDate, notes } = req.body;

      if (!supplierId || !items || items.length === 0) {
        return wrapper.response(res, 400, "Supplier dan daftar barang konsinyasi wajib diisi");
      }

      const consignmentNumber = generatePoNumber("KSN");

      // 1. Create consignment header
      const { data: consignment, error: headerErr } = await consignmentModel.createConsignment({
        store_id: storeId,
        supplier_id: supplierId,
        consignment_number: consignmentNumber,
        start_date: startDate || new Date().toISOString().slice(0, 10),
        end_date: endDate || null,
        status: "active",
        notes: notes || "",
      });

      if (headerErr) return wrapper.response(res, 400, headerErr.message);

      // 2. Add consignment items and increment stock
      const createdItems = [];
      for (const item of items) {
        const { data: cItem } = await consignmentModel.addConsignmentItem({
          consignment_id: consignment.id,
          product_id: item.productId,
          variant_id: item.variantId || null,
          initial_qty: Number(item.qty),
          remaining_qty: Number(item.qty),
          commission_type: item.commissionType || "percentage",
          commission_rate: Number(item.commissionRate || 10),
          unit_cost: Number(item.unitCost || 0),
          unit_price: Number(item.unitPrice || 0),
        });
        if (cItem) createdItems.push(cItem);

        // Update product variant stock and record mutation
        if (item.variantId) {
          const { data: prod } = await productModel.getProductById(item.productId, storeId);
          const variant = prod?.product_variants?.find((v) => v.id === item.variantId);
          if (variant) {
            const currentStock = Number(variant.stock || 0);
            const newStock = currentStock + Number(item.qty);
            await productModel.updateVariant(variant.id, { stock: newStock });
            await productModel.recordStockMutation({
              store_id: storeId,
              product_id: item.productId,
              variant_id: item.variantId,
              type: "in",
              qty: Number(item.qty),
              previous_stock: currentStock,
              current_stock: newStock,
              reference_id: consignmentNumber,
              notes: `Penerimaan barang konsinyasi ${consignmentNumber}`,
              created_by: req.user.userId,
            });
          }
        }
      }

      return wrapper.response(res, 201, "Konsinyasi baru berhasil dibuat", {
        ...consignment,
        items: createdItems,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  settleConsignment: async (req, res) => {
    try {
      const { id } = req.params;
      const storeId = req.user.storeId;

      const { data: consignment, error } = await consignmentModel.getConsignmentById(id, storeId);
      if (error || !consignment) return wrapper.response(res, 404, "Konsinyasi tidak ditemukan");

      let totalSoldAmount = 0;
      let totalCommission = 0;
      let totalSupplierPayout = 0;

      for (const item of consignment.consignment_items || []) {
        const soldQty = Number(item.sold_qty || 0);
        const itemSales = soldQty * Number(item.unit_price);
        let comm = 0;
        if (item.commission_type === "percentage") {
          comm = itemSales * (Number(item.commission_rate) / 100);
        } else {
          comm = soldQty * Number(item.commission_rate);
        }
        totalSoldAmount += itemSales;
        totalCommission += comm;
        totalSupplierPayout += itemSales - comm;
      }

      const { data: settlement } = await consignmentModel.createSettlement({
        consignment_id: id,
        store_id: storeId,
        total_sold_amount: totalSoldAmount,
        store_commission: totalCommission,
        supplier_payout: totalSupplierPayout,
        settlement_date: new Date().toISOString().slice(0, 10),
        payment_status: "paid",
      });

      return wrapper.response(res, 200, "Settlement bagi hasil konsinyasi berhasil diproses", settlement);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },
};
