const reportModel = require("../models/report");
const wrapper = require("../utils/wrapper");

module.exports = {
  getExecutiveDashboard: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { startDate, endDate } = req.query;

      const { data: transactions } = await reportModel.getCompletedTransactions(storeId, startDate, endDate);
      const { data: expenses } = await reportModel.getStoreExpenses(storeId, startDate, endDate);
      const { data: debts } = await reportModel.getStoreDebts(storeId);

      const txList = transactions || [];
      const expList = expenses || [];
      const debtList = debts || [];

      // 1. Total Omset / Gross Sales
      const totalRevenue = txList.reduce((sum, t) => sum + Number(t.grand_total || 0), 0);
      // 2. Total Transaksi
      const totalTransactions = txList.length;
      // 3. AOV (Average Order Value)
      const aov = totalTransactions > 0 ? Math.round(totalRevenue / totalTransactions) : 0;
      // 4. Total Diskon
      const totalDiscount = txList.reduce((sum, t) => sum + Number(t.total_discount || 0), 0);
      // 5. Total Biaya Operasional / Pengeluaran
      const totalExpenses = expList.reduce((sum, e) => sum + Number(e.amount || 0), 0);

      // 6. Estimasi Laba Kotor (Estimasi margin 30% atau COGS)
      let estimatedCogs = 0;
      txList.forEach((t) => {
        (t.items || []).forEach((item) => {
          const cost = Number(item.costPrice || item.purchasePrice || 0);
          const qty = Number(item.qty || 1);
          estimatedCogs += cost * qty;
        });
      });
      if (estimatedCogs === 0 && totalRevenue > 0) {
        estimatedCogs = totalRevenue * 0.7; // default 30% margin jika costPrice 0
      }
      const grossProfit = totalRevenue - estimatedCogs;
      // 7. Laba Bersih (Net Profit)
      const netProfit = grossProfit - totalExpenses;

      // 8. Total Piutang Aktif
      const totalActiveDebts = debtList
        .filter((d) => d.status !== "paid")
        .reduce((sum, d) => sum + Number(d.remaining_debt || 0), 0);

      return wrapper.response(res, 200, "Ringkasan Eksekutif 8 KPI Toko", {
        kpi: {
          totalRevenue,
          totalTransactions,
          aov,
          totalDiscount,
          estimatedCogs,
          grossProfit,
          totalExpenses,
          netProfit,
          totalActiveDebts,
        },
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getSalesReport: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { groupBy = "daily", startDate, endDate } = req.query;
      const { data: transactions } = await reportModel.getCompletedTransactions(storeId, startDate, endDate);

      const grouped = {};
      const byPaymentMethod = {};
      const byCashier = {};

      (transactions || []).forEach((t) => {
        // Group by date
        const dateKey = t.created_at.slice(0, 10);
        if (!grouped[dateKey]) {
          grouped[dateKey] = { date: dateKey, totalSales: 0, totalCount: 0 };
        }
        grouped[dateKey].totalSales += Number(t.grand_total || 0);
        grouped[dateKey].totalCount += 1;

        // Group by payment method
        const pm = t.payment_method || "tunai";
        byPaymentMethod[pm] = (byPaymentMethod[pm] || 0) + Number(t.grand_total || 0);

        // Group by cashier
        const cashierName = t.users?.name || "Kasir";
        byCashier[cashierName] = (byCashier[cashierName] || 0) + Number(t.grand_total || 0);
      });

      return wrapper.response(res, 200, "Laporan Penjualan Terperinci", {
        salesByDate: Object.values(grouped),
        salesByPaymentMethod: byPaymentMethod,
        salesByCashier: byCashier,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getProductPerformanceReport: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { startDate, endDate } = req.query;
      const { data: transactions } = await reportModel.getCompletedTransactions(storeId, startDate, endDate);

      const productSales = {};

      (transactions || []).forEach((t) => {
        (t.items || []).forEach((item) => {
          const key = item.productId || item.name;
          if (!productSales[key]) {
            productSales[key] = {
              productId: item.productId,
              name: item.name,
              variantName: item.variantName || "-",
              qtySold: 0,
              totalRevenue: 0,
            };
          }
          productSales[key].qtySold += Number(item.qty || 1);
          productSales[key].totalRevenue += Number(item.subtotal || item.price * (item.qty || 1));
        });
      });

      const sortedProducts = Object.values(productSales).sort((a, b) => b.qtySold - a.qtySold);
      const top10 = sortedProducts.slice(0, 10);
      const bottom10 = sortedProducts.slice(-10).reverse();

      return wrapper.response(res, 200, "Laporan Kinerja Produk (Best & Worst Performers)", {
        topPerformers: top10,
        worstPerformers: bottom10,
        allProductsRanking: sortedProducts,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getProfitLossReport: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { startDate, endDate } = req.query;

      const { data: transactions } = await reportModel.getCompletedTransactions(storeId, startDate, endDate);
      const { data: expenses } = await reportModel.getStoreExpenses(storeId, startDate, endDate);

      const revenue = (transactions || []).reduce((sum, t) => sum + Number(t.grand_total || 0), 0);
      const expenseTotal = (expenses || []).reduce((sum, e) => sum + Number(e.amount || 0), 0);
      const cogs = revenue * 0.7; // standar kalkulasi HPP atau dari record cost_price
      const grossMargin = revenue - cogs;
      const netProfit = grossMargin - expenseTotal;

      return wrapper.response(res, 200, "Laporan Laba Rugi (P&L)", {
        income: {
          grossRevenue: revenue,
          costOfGoodsSold: cogs,
          grossMargin,
        },
        operationalExpenses: {
          totalExpenses: expenseTotal,
          expensesList: expenses || [],
        },
        netProfit,
        profitMarginPercentage: revenue > 0 ? ((netProfit / revenue) * 100).toFixed(2) + "%" : "0%",
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  getShiftHistoryReport: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { limit = 30 } = req.query;
      const { data, error } = await reportModel.getShifts(storeId, parseInt(limit, 10));
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Laporan Riwayat Shift & Rekonsiliasi Kasir", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },
};
