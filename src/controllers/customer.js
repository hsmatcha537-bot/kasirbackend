const customerModel = require("../models/customer");
const wrapper = require("../utils/wrapper");

module.exports = {
  getCustomers: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { search } = req.query;
      const { data, error } = await customerModel.getCustomers(storeId, search);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Daftar pelanggan", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  createCustomer: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { name, phone, email, address, creditLimit = 0 } = req.body;
      if (!name) return wrapper.response(res, 400, "Nama pelanggan wajib diisi");

      const { data, error } = await customerModel.createCustomer({
        store_id: storeId,
        name,
        phone: phone || null,
        email: email || null,
        address: address || null,
        credit_limit: Number(creditLimit),
        rfm_segment: "Potential",
      });

      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 201, "Pelanggan berhasil ditambahkan", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getCustomerDetail: async (req, res) => {
    try {
      const { id } = req.params;
      const storeId = req.user.storeId;
      const { data, error } = await customerModel.getCustomerById(id, storeId);
      if (error || !data) return wrapper.response(res, 404, "Pelanggan tidak ditemukan");
      return wrapper.response(res, 200, "Detail profil dan riwayat pelanggan", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getDebts: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { status } = req.query;
      const { data, error } = await customerModel.getCustomerDebts(storeId, status);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Daftar piutang pelanggan", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  payDebt: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const userId = req.user.userId;
      const { debtId, customerId, amount, paymentMethod, notes } = req.body;

      if (!debtId || !amount || Number(amount) <= 0) {
        return wrapper.response(res, 400, "Debt ID dan jumlah pembayaran wajib diisi valid");
      }

      const payAmount = Number(amount);

      // Record payment log
      const { data: payment } = await customerModel.recordDebtPayment({
        store_id: storeId,
        debt_id: debtId,
        customer_id: customerId,
        amount: payAmount,
        payment_method: paymentMethod || "tunai",
        notes: notes || "Pelunasan piutang",
        created_by: userId,
      });

      // Update debt record
      const { data: debts } = await customerModel.getCustomerDebts(storeId, null);
      const targetDebt = debts?.find((d) => d.id === debtId);
      if (targetDebt) {
        const remaining = Number(targetDebt.remaining_debt) - payAmount;
        const newStatus = remaining <= 0 ? "paid" : "partial";
        await customerModel.updateDebtRemaining(debtId, {
          remaining_debt: Math.max(0, remaining),
          status: newStatus,
        });
      }

      return wrapper.response(res, 200, "Pembayaran piutang berhasil dicatat", payment);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getRFMAnalysis: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data: customers } = await customerModel.getCustomers(storeId);

      // Group customers by RFM segment
      const summary = {
        Champion: [],
        Loyal: [],
        Potential: [],
        AtRisk: [],
        Lost: [],
      };

      (customers || []).forEach((c) => {
        const spent = Number(c.total_spent || 0);
        const tx = Number(c.total_transactions || 0);

        let segment = "Potential";
        if (spent > 5000000 && tx >= 10) segment = "Champion";
        else if (spent > 1500000 && tx >= 5) segment = "Loyal";
        else if (tx === 1) segment = "Potential";
        else if (tx > 3 && spent < 500000) segment = "AtRisk";

        if (summary[segment]) summary[segment].push(c);
        else summary.Potential.push(c);
      });

      return wrapper.response(res, 200, "Segmentasi Analisis RFM Pelanggan", {
        summary: {
          ChampionCount: summary.Champion.length,
          LoyalCount: summary.Loyal.length,
          PotentialCount: summary.Potential.length,
          AtRiskCount: summary.AtRisk.length,
          LostCount: summary.Lost.length,
        },
        customersBySegment: summary,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },
};
