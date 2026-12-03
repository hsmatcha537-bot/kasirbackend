const transactionModel = require("../models/transaction");
const productModel = require("../models/product");
const { generateInvoiceNumber } = require("../utils/generateKeys");
const wrapper = require("../utils/wrapper");

module.exports = {
  createTransaction: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const userId = req.user.userId;
      const {
        shiftId,
        customerId,
        deviceId,
        items = [],
        subtotal,
        discountType = "nominal",
        discountValue = 0,
        totalDiscount = 0,
        taxAmount = 0,
        serviceCharge = 0,
        shippingCost = 0,
        grandTotal,
        paymentMethod = "tunai",
        paymentDetails = {},
        paidAmount = 0,
        changeAmount = 0,
        notes = "",
        isHold = false,
      } = req.body;

      if (!items || items.length === 0) {
        return wrapper.response(res, 400, "Transaksi harus memiliki minimal 1 produk/item.");
      }

      const invoiceNumber = generateInvoiceNumber("INV");
      const transactionStatus = isHold ? "hold" : "completed";

      // 1. Save Transaction
      const { data: transaction, error: txError } = await transactionModel.createTransaction({
        store_id: storeId,
        shift_id: shiftId || null,
        invoice_number: invoiceNumber,
        customer_id: customerId || null,
        user_id: userId,
        device_id: deviceId || null,
        items,
        subtotal: subtotal || grandTotal,
        discount_type: discountType,
        discount_value: discountValue,
        total_discount: totalDiscount,
        tax_amount: taxAmount,
        service_charge: serviceCharge,
        shipping_cost: shippingCost,
        grand_total: grandTotal,
        payment_method: paymentMethod,
        payment_details: paymentDetails,
        paid_amount: paidAmount,
        change_amount: changeAmount,
        status: transactionStatus,
        notes,
      });

      if (txError || !transaction) {
        return wrapper.response(res, 400, "Gagal memproses transaksi: " + txError?.message);
      }

      // 2. If completed, deduct inventory and log stock mutations
      if (transactionStatus === "completed") {
        for (const item of items) {
          if (item.variantId) {
            // Deduct variant stock
            const { data: prod } = await productModel.getProductById(item.productId, storeId);
            const variant = prod?.product_variants?.find((v) => v.id === item.variantId);
            if (variant) {
              const currentStock = Number(variant.stock || 0);
              const qtySold = Number(item.qty || 1);
              const newStock = currentStock - qtySold;

              await productModel.updateVariant(variant.id, { stock: newStock });

              await productModel.recordStockMutation({
                store_id: storeId,
                product_id: item.productId,
                variant_id: variant.id,
                type: "sale",
                qty: qtySold,
                previous_stock: currentStock,
                current_stock: newStock,
                reference_id: invoiceNumber,
                notes: `Penjualan Invoice ${invoiceNumber}`,
                created_by: userId,
              });
            }
          }
        }

        // If payment method is 'piutang', record debt
        if (paymentMethod === "piutang" && customerId) {
          const debtAmount = Number(grandTotal) - Number(paidAmount);
          if (debtAmount > 0) {
            await transactionModel.recordCustomerDebt({
              store_id: storeId,
              customer_id: customerId,
              transaction_id: transaction.id,
              total_debt: debtAmount,
              remaining_debt: debtAmount,
              due_date: req.body.dueDate || null,
              status: "unpaid",
            });
          }
        }
      }

      return wrapper.response(res, 201, "Transaksi kasir berhasil disimpan", transaction);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  getAllTransactions: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      let { page = 1, limit = 20, status = "", startDate = "", endDate = "" } = req.query;
      page = Math.max(1, parseInt(page, 10));
      limit = Math.max(1, parseInt(limit, 10));
      const offset = (page - 1) * limit;

      const totalData = await transactionModel.getCountTransactions(storeId, status, startDate, endDate);
      const totalPage = Math.ceil(totalData / limit);

      const { data, error } = await transactionModel.getAllTransactions(storeId, offset, limit, status, startDate, endDate);
      if (error) return wrapper.response(res, 400, error.message);

      const pagination = { page, totalPage, limit, totalData };
      return wrapper.response(res, 200, "Daftar riwayat transaksi", data, pagination);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getTransactionDetail: async (req, res) => {
    try {
      const { id } = req.params;
      const storeId = req.user.storeId;
      const { data, error } = await transactionModel.getTransactionById(id, storeId);
      if (error || !data) return wrapper.response(res, 404, "Transaksi tidak ditemukan");

      // Generate ESC/POS thermal printable preview structure
      const receiptFormat = {
        storeName: data.stores?.name,
        address: data.stores?.address,
        phone: data.stores?.phone,
        receiptHeader: data.stores?.receipt_header,
        receiptFooter: data.stores?.receipt_footer,
        invoiceNumber: data.invoice_number,
        date: data.created_at,
        cashier: data.users?.name,
        customer: data.customers?.name || "Pelanggan Umum",
        items: data.items,
        subtotal: data.subtotal,
        discount: data.total_discount,
        tax: data.tax_amount,
        serviceCharge: data.service_charge,
        shippingCost: data.shipping_cost,
        grandTotal: data.grand_total,
        paymentMethod: data.payment_method,
        paidAmount: data.paid_amount,
        changeAmount: data.change_amount,
      };

      return wrapper.response(res, 200, "Detail transaksi dan format struk printer", {
        transaction: data,
        receiptFormat,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  refundTransaction: async (req, res) => {
    try {
      const { id } = req.params;
      const storeId = req.user.storeId;
      const userId = req.user.userId;

      const { data: tx, error: fetchErr } = await transactionModel.getTransactionById(id, storeId);
      if (fetchErr || !tx) return wrapper.response(res, 404, "Transaksi tidak ditemukan");

      if (tx.status === "refunded") {
        return wrapper.response(res, 400, "Transaksi ini sudah pernah di-refund");
      }

      // Restore stock
      if (tx.items && tx.items.length > 0) {
        for (const item of tx.items) {
          if (item.variantId) {
            const { data: prod } = await productModel.getProductById(item.productId, storeId);
            const variant = prod?.product_variants?.find((v) => v.id === item.variantId);
            if (variant) {
              const currentStock = Number(variant.stock || 0);
              const restoredStock = currentStock + Number(item.qty || 1);

              await productModel.updateVariant(variant.id, { stock: restoredStock });

              await productModel.recordStockMutation({
                store_id: storeId,
                product_id: item.productId,
                variant_id: variant.id,
                type: "return",
                qty: Number(item.qty || 1),
                previous_stock: currentStock,
                current_stock: restoredStock,
                reference_id: tx.invoice_number,
                notes: `Refund transaksi ${tx.invoice_number}`,
                created_by: userId,
              });
            }
          }
        }
      }

      const { data: updated } = await transactionModel.updateTransactionStatus(id, storeId, "refunded");
      return wrapper.response(res, 200, "Transaksi berhasil di-refund dan stok dikembalikan", updated);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },
};
