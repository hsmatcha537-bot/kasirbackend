const storeModel = require("../models/store");
const wrapper = require("../utils/wrapper");

module.exports = {
  getStoreSettings: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data, error } = await storeModel.getStoreById(storeId);
      if (error || !data) return wrapper.response(res, 404, "Toko tidak ditemukan");
      return wrapper.response(res, 200, "Pengaturan toko saat ini", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },

  updateStoreSettings: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const {
        name,
        phone,
        address,
        businessMode,
        logoUrl,
        receiptHeader,
        receiptFooter,
        taxPercentage,
        serviceChargePercentage,
      } = req.body;

      const updatePayload = {};
      if (name) updatePayload.name = name;
      if (phone !== undefined) updatePayload.phone = phone;
      if (address !== undefined) updatePayload.address = address;
      if (businessMode) updatePayload.business_mode = businessMode;
      if (logoUrl !== undefined) updatePayload.logo_url = logoUrl;
      if (receiptHeader !== undefined) updatePayload.receipt_header = receiptHeader;
      if (receiptFooter !== undefined) updatePayload.receipt_footer = receiptFooter;
      if (taxPercentage !== undefined) updatePayload.tax_percentage = Number(taxPercentage);
      if (serviceChargePercentage !== undefined) updatePayload.service_charge_percentage = Number(serviceChargePercentage);
      updatePayload.updated_at = new Date().toISOString();

      const { data, error } = await storeModel.updateStore(storeId, updatePayload);
      if (error) return wrapper.response(res, 400, error.message);

      return wrapper.response(res, 200, "Pengaturan toko berhasil diperbarui", data);
    } catch (error) {
      return wrapper.response(res, 500, error.message);
    }
  },
};
