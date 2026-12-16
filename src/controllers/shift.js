const shiftModel = require("../models/shift");
const wrapper = require("../utils/wrapper");

module.exports = {
  getCurrentShift: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const userId = req.user.userId;
      const { data, error } = await shiftModel.getCurrentOpenShift(storeId, userId);
      if (error && error.code !== "PGRST116") return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Status shift aktif", data || null);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  openShift: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const userId = req.user.userId;
      const { openingCash = 0, deviceId, notes } = req.body;

      // Check if already open
      const { data: existing } = await shiftModel.getCurrentOpenShift(storeId, userId);
      if (existing) {
        return wrapper.response(res, 409, "Anda masih memiliki shift yang sedang aktif. Silakan tutup shift sebelumnya terlebih dahulu.");
      }

      const { data: newShift, error } = await shiftModel.openShift({
        store_id: storeId,
        user_id: userId,
        device_id: deviceId || null,
        opening_cash: Number(openingCash),
        status: "open",
        opened_at: new Date().toISOString(),
        notes: notes || "Buka kasir",
      });

      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 201, "Shift kasir berhasil dibuka", newShift);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  closeShift: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const userId = req.user.userId;
      const { shiftId, closingCash = 0, notes } = req.body;

      const { data: shift } = await shiftModel.getShiftById(shiftId, storeId);
      if (!shift || shift.status !== "open") {
        return wrapper.response(res, 404, "Shift tidak ditemukan atau sudah ditutup.");
      }

      // Calculate shift totals from transactions
      const { data: transactions } = await shiftModel.getShiftTransactions(shiftId);
      let totalSalesCash = 0;
      let totalSalesNonCash = 0;
      let totalRefunds = 0;

      (transactions || []).forEach((t) => {
        if (t.status === "completed") {
          if (t.payment_method === "tunai" || t.payment_method === "cash") {
            totalSalesCash += Number(t.grand_total);
          } else {
            totalSalesNonCash += Number(t.grand_total);
          }
        } else if (t.status === "refunded") {
          totalRefunds += Number(t.grand_total);
        }
      });

      // Fetch expenses
      const { data: expenses } = await shiftModel.getExpenses(storeId, shiftId);
      const totalExpenses = (expenses || []).reduce((acc, curr) => acc + Number(curr.amount || 0), 0);

      // Expected Cash in drawer = Opening Cash + Cash Sales - Refunds - Expenses
      const expectedCash = Number(shift.opening_cash) + totalSalesCash - totalRefunds - totalExpenses;
      const actualClosingCash = Number(closingCash);
      const cashDifference = actualClosingCash - expectedCash; // Selisih lebih (+) atau kurang (-)

      const { data: closedShift, error: updateErr } = await shiftModel.closeShift(shiftId, {
        closing_cash: actualClosingCash,
        expected_cash: expectedCash,
        cash_difference: cashDifference,
        total_sales_cash: totalSalesCash,
        total_sales_non_cash: totalSalesNonCash,
        total_refunds: totalRefunds,
        total_expenses: totalExpenses,
        status: "closed",
        closed_at: new Date().toISOString(),
        notes: notes || "Tutup shift",
      });

      if (updateErr) return wrapper.response(res, 400, updateErr.message);

      return wrapper.response(res, 200, "Shift kasir berhasil ditutup dengan rekonsiliasi kas", {
        summary: closedShift,
        reconciliation: {
          openingCash: shift.opening_cash,
          totalSalesCash,
          totalSalesNonCash,
          totalExpenses,
          totalRefunds,
          expectedCash,
          actualClosingCash,
          cashDifference,
        },
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  // Expenses
  recordExpense: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const userId = req.user.userId;
      const { shiftId, categoryId, amount, paymentMethod, receiptImageUrl, notes } = req.body;

      if (!amount || Number(amount) <= 0) {
        return wrapper.response(res, 400, "Jumlah pengeluaran harus lebih besar dari 0");
      }

      const { data, error } = await shiftModel.createExpense({
        store_id: storeId,
        shift_id: shiftId || null,
        category_id: categoryId || null,
        amount: Number(amount),
        payment_method: paymentMethod || "kas_laci",
        receipt_image_url: receiptImageUrl || null,
        notes: notes || "",
        user_id: userId,
      });

      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 201, "Pengeluaran kasir berhasil dicatat", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getExpenses: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { shiftId } = req.query;
      const { data, error } = await shiftModel.getExpenses(storeId, shiftId);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Riwayat pengeluaran", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getExpenseCategories: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data, error } = await shiftModel.getExpenseCategories(storeId);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Daftar kategori pengeluaran", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getActiveStoreShifts: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data, error } = await shiftModel.getActiveStoreShifts(storeId);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Daftar shift kasir yang sedang aktif saat ini", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  forceCloseShift: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { shiftId } = req.params;
      const { notes } = req.body;

      const { data: shift } = await shiftModel.getShiftById(shiftId, storeId);
      if (!shift || shift.status !== "open") {
        return wrapper.response(res, 404, "Shift tidak ditemukan atau sudah ditutup.");
      }

      const { data: transactions } = await shiftModel.getShiftTransactions(shiftId);
      let totalSalesCash = 0;
      let totalSalesNonCash = 0;
      (transactions || []).forEach((t) => {
        if (t.status === "completed") {
          if (t.payment_method === "tunai" || t.payment_method === "cash") totalSalesCash += Number(t.grand_total);
          else totalSalesNonCash += Number(t.grand_total);
        }
      });

      const { data: expenses } = await shiftModel.getExpenses(storeId, shiftId);
      const totalExpenses = (expenses || []).reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
      const expectedCash = Number(shift.opening_cash) + totalSalesCash - totalExpenses;

      const { data: closedShift, error: updateErr } = await shiftModel.closeShift(shiftId, {
        closing_cash: expectedCash,
        expected_cash: expectedCash,
        cash_difference: 0,
        total_sales_cash: totalSalesCash,
        total_sales_non_cash: totalSalesNonCash,
        total_expenses: totalExpenses,
        status: "closed",
        closed_at: new Date().toISOString(),
        notes: notes || "Ditutup paksa (Force Closed) dari Dashboard Web Admin",
      });

      if (updateErr) return wrapper.response(res, 400, updateErr.message);
      return wrapper.response(res, 200, "Shift kasir berhasil ditutup dari Web Admin", closedShift);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },
};
