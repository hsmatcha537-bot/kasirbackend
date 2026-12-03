const promoModel = require("../models/promo");
const wrapper = require("../utils/wrapper");

module.exports = {
  getPromotions: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { activeOnly } = req.query;
      const { data, error } = await promoModel.getPromotions(storeId, activeOnly === "true");
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Daftar promosi toko", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  createPromo: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { name, promoType, rules, minPurchase, startDate, endDate } = req.body;

      if (!name || !promoType || !startDate || !endDate) {
        return wrapper.response(res, 400, "Nama promo, jenis promo, tanggal mulai dan tanggal selesai wajib diisi");
      }

      const { data, error } = await promoModel.createPromo({
        store_id: storeId,
        name,
        promo_type: promoType, // 'tebus_murah', 'buy_x_get_y', 'tiered_discount', 'bundle'
        rules: rules || {},
        min_purchase: minPurchase || 0,
        start_date: startDate,
        end_date: endDate,
        is_active: true,
      });

      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 201, "Promosi berhasil dibuat", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  updatePromo: async (req, res) => {
    try {
      const { id } = req.params;
      const storeId = req.user.storeId;
      const updateData = req.body;

      const { data, error } = await promoModel.updatePromo(id, storeId, updateData);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Promosi berhasil diperbarui", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  deletePromo: async (req, res) => {
    try {
      const { id } = req.params;
      const storeId = req.user.storeId;
      const { error } = await promoModel.deletePromo(id, storeId);
      if (error) return wrapper.response(res, 400, error.message);
      return wrapper.response(res, 200, "Promosi berhasil dihapus");
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },
};
