const preorderModel = require("../models/preorder");
const { generatePoNumber } = require("../utils/generateKeys");
const wrapper = require("../utils/wrapper");

module.exports = {
  createPreOrder: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const userId = req.user.userId;
      const { customerId, pickupDate, items = [], subtotal, discount = 0, tax = 0, totalAmount, downPayment = 0, notes } = req.body;

      if (!pickupDate || !items || items.length === 0) {
        return wrapper.response(res, 400, "Tanggal pengambilan dan daftar item pre-order wajib diisi");
      }

      const total = Number(totalAmount || subtotal);
      const dp = Number(downPayment || 0);
      const remaining = total - dp;
      let paymentStatus = "unpaid";
      if (dp >= total) paymentStatus = "paid";
      else if (dp > 0) paymentStatus = "dp";

      const poNumber = generatePoNumber("PO-CUST");

      const { data, error } = await preorderModel.createPreOrder({
        store_id: storeId,
        customer_id: customerId || null,
        po_number: poNumber,
        pickup_date: pickupDate,
        items,
        subtotal: Number(subtotal || total),
        discount: Number(discount),
        tax: Number(tax),
        total_amount: total,
        down_payment: dp,
        remaining_amount: remaining,
        payment_status: paymentStatus,
        fulfillment_status: "pending",
        notes: notes || "",
        created_by: userId,
      });

      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 201, "Pesanan Pre-Order berhasil dicatat", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getAllPreOrders: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { status } = req.query;
      const { data, error } = await preorderModel.getAllPreOrders(storeId, status);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Daftar pesanan Pre-Order", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  updateStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const storeId = req.user.storeId;
      const { fulfillmentStatus, paymentStatus, paidAmount } = req.body;

      const updatePayload = {};
      if (fulfillmentStatus) updatePayload.fulfillment_status = fulfillmentStatus;
      if (paymentStatus) updatePayload.payment_status = paymentStatus;
      if (paidAmount !== undefined) {
        const { data: po } = await preorderModel.getPreOrderById(id, storeId);
        if (po) {
          const newDp = Number(po.down_payment) + Number(paidAmount);
          const remaining = Number(po.total_amount) - newDp;
          updatePayload.down_payment = newDp;
          updatePayload.remaining_amount = Math.max(0, remaining);
          if (remaining <= 0) updatePayload.payment_status = "paid";
        }
      }

      const { data, error } = await preorderModel.updatePreOrderStatus(id, storeId, updatePayload);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Status Pre-Order diperbarui", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },
};
