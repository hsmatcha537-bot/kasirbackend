const licenseModel = require("../models/license");
const authModel = require("../models/auth");
const storeModel = require("../models/store");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const wrapper = require("../utils/wrapper");

module.exports = {
  getLicenses: async (req, res) => {
    try {
      const { data: licenses, error } = await licenseModel.getAllVendorLicenses();
      if (error) {
        return wrapper.response(res, 400, error.message);
      }
      return wrapper.response(res, 200, "Daftar seluruh lisensi pembeli (Vendor Admin)", licenses);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  activateDevice: async (req, res) => {
    try {
      const { licenseKey, deviceId, deviceName, deviceModel } = req.body;

      const rawKey = typeof licenseKey === "string" ? licenseKey.trim() : "";
      const rawDeviceId = typeof deviceId === "string" ? deviceId.trim() : "";

      if (!rawKey || !rawDeviceId) {
        return wrapper.response(res, 400, "License Key dan Device ID (Hardware ID HP) wajib disertakan");
      }

      const { data: license, error } = await licenseModel.findByKey(rawKey);
      if (error || !license) {
        return wrapper.response(res, 404, "Kunci lisensi tidak valid atau tidak ditemukan");
      }

      if (!license.is_active) {
        return wrapper.response(res, 403, "Lisensi ini telah dinonaktifkan oleh penjual software.");
      }

      // Check Expiration Date
      if (license.expires_at) {
        const now = new Date();
        const expDate = new Date(license.expires_at);
        if (now > expDate) {
          return wrapper.response(
            res,
            403,
            `Masa aktif lisensi ini telah berakhir pada ${expDate.toLocaleDateString("id-ID")}. Silakan perpanjang paket di Shopee.`
          );
        }
      }

      // Check if already bound to another device
      if (license.device_id && license.device_id !== rawDeviceId) {
        return wrapper.response(
          res,
          409,
          `Kunci lisensi ini sudah terikat pada HP lain [${license.device_name || license.device_id}]. Hubungi penjual di Shopee untuk mereset keterikatan HP jika Anda ganti perangkat.`
        );
      }

      // Activate/bind device
      const { data: updatedLicense, error: updateError } = await licenseModel.updateLicense(license.id, {
        device_id: rawDeviceId,
        device_name: deviceName || "Android POS Terminal",
        device_model: deviceModel || "Smartphone",
        activated_at: license.activated_at || new Date().toISOString(),
        last_sync_at: new Date().toISOString(),
      });

      if (updateError || !updatedLicense) {
        return wrapper.response(res, 500, "Gagal mengaktivasi lisensi: " + (updateError?.message || "Data lisensi tidak ditemukan"));
      }

      return wrapper.response(res, 200, "Perangkat HP Android berhasil diaktivasi!", {
        licenseKey: updatedLicense.license_key || license.license_key,
        deviceId: updatedLicense.device_id || rawDeviceId,
        store: updatedLicense.stores || license.stores,
        businessMode: (updatedLicense.stores || license.stores)?.business_mode,
        planType: updatedLicense.plan_type || license.plan_type,
        expiresAt: updatedLicense.expires_at || license.expires_at,
        activatedAt: updatedLicense.activated_at,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  verifyDevice: async (req, res) => {
    try {
      const { licenseKey, deviceId } = req.query;

      if (!licenseKey || !deviceId) {
        return wrapper.response(res, 400, "License Key dan Device ID wajib disertakan untuk verifikasi");
      }

      const { data: license, error } = await licenseModel.findByKey(licenseKey);
      if (error || !license) {
        return wrapper.response(res, 404, "Lisensi tidak ditemukan", { isValid: false });
      }

      if (!license.is_active || license.device_id !== deviceId) {
        return wrapper.response(res, 403, "Device tidak terdaftar pada lisensi ini atau telah dinonaktifkan", { isValid: false });
      }

      // Check Expiration
      if (license.expires_at && new Date() > new Date(license.expires_at)) {
        return wrapper.response(res, 403, "Masa aktif lisensi telah berakhir. Silakan perpanjang paket di Shopee.", {
          isValid: false,
          isExpired: true,
        });
      }

      return wrapper.response(res, 200, "Lisensi valid dan terverifikasi", {
        isValid: true,
        storeId: license.store_id,
        storeName: license.stores?.name,
        businessMode: license.stores?.business_mode,
        expiresAt: license.expires_at,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  transferDevice: async (req, res) => {
    try {
      const { licenseKey, newDeviceId, newDeviceName, newDeviceModel, ownerEmail, password } = req.body;

      if (!licenseKey || !newDeviceId) {
        return wrapper.response(res, 400, "License Key dan New Device ID wajib disertakan");
      }

      const { data: license, error } = await licenseModel.findByKey(licenseKey);
      if (error || !license) {
        return wrapper.response(res, 404, "Kunci lisensi tidak valid");
      }

      // Transfer / re-bind to new phone
      const deactivationCount = (license.deactivation_count || 0) + 1;
      const { data: updated, error: updateError } = await licenseModel.updateLicense(license.id, {
        device_id: newDeviceId,
        device_name: newDeviceName || "New Android Phone",
        device_model: newDeviceModel || "Smartphone",
        deactivation_count: deactivationCount,
        last_sync_at: new Date().toISOString(),
      });

      if (updateError || !updated) {
        return wrapper.response(res, 500, "Gagal memindahkan lisensi: " + (updateError?.message || "Data lisensi tidak ditemukan"));
      }

      return wrapper.response(res, 200, "Aktivasi lisensi berhasil dipindahkan ke HP baru!", {
        licenseKey: updated.license_key || license.license_key,
        newDeviceId: updated.device_id || newDeviceId,
        deactivationCount,
        store: updated.stores || license.stores,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  generateLicense: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { customNote } = req.body;
      const crypto = require("crypto");
      const part1 = crypto.randomBytes(3).toString("hex").toUpperCase();
      const part2 = crypto.randomBytes(3).toString("hex").toUpperCase();
      const licenseKey = `POS-${new Date().getFullYear()}-${part1}-${part2}`;

      const { data: newLic, error } = await licenseModel.createLicense({
        store_id: storeId,
        license_key: licenseKey,
        device_name: customNote || null,
        is_active: 1,
      });

      if (error) {
        return wrapper.response(res, 400, "Gagal membuat lisensi baru: " + error.message);
      }

      return wrapper.response(res, 201, "Lisensi perangkat baru berhasil dibuat!", newLic);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  updateLicenseDetails: async (req, res) => {
    try {
      const { id } = req.params;
      const {
        buyer_name,
        buyer_phone,
        buyer_email,
        new_password,
        notes,
        device_id,
        device_name,
        device_model,
        is_active,
      } = req.body;

      const { data: lic, error: findErr } = await licenseModel.findById(id);
      if (findErr || !lic) {
        return wrapper.response(res, 404, "Lisensi tidak ditemukan");
      }

      const updateFields = {
        updated_at: new Date().toISOString(),
      };

      if (buyer_name !== undefined) updateFields.buyer_name = buyer_name ? buyer_name.trim() : null;
      if (buyer_phone !== undefined) updateFields.buyer_phone = buyer_phone ? buyer_phone.trim() : null;
      if (buyer_email !== undefined) updateFields.buyer_email = buyer_email ? buyer_email.trim() : null;
      if (new_password && typeof new_password === "string" && new_password.trim()) {
        updateFields.buyer_initial_password = new_password.trim();
      }
      if (notes !== undefined) updateFields.notes = notes || null;
      if (device_name !== undefined) updateFields.device_name = device_name ? device_name.trim() : null;
      if (device_model !== undefined) updateFields.device_model = device_model ? device_model.trim() : null;
      if (is_active !== undefined) updateFields.is_active = is_active ? 1 : 0;

      if (device_id !== undefined) {
        const cleanDevId = typeof device_id === "string" ? device_id.trim() : device_id;
        if (!cleanDevId) {
          updateFields.device_id = null;
          updateFields.device_name = null;
          updateFields.device_model = null;
          updateFields.activated_at = null;
          if (lic.device_id) {
            updateFields.deactivation_count = (lic.deactivation_count || 0) + 1;
          }
        } else {
          updateFields.device_id = cleanDevId;
          if (!lic.activated_at) {
            updateFields.activated_at = new Date().toISOString();
          }
        }
      }

      const { data: updated, error } = await licenseModel.updateLicense(id, updateFields);
      if (error || !updated) {
        return wrapper.response(res, 400, "Gagal memperbarui data lisensi & perangkat: " + (error?.message || "Error"));
      }

      // Sinkronkan password baru ke akun owner toko di tabel users jika diisi
      if (lic.store_id && new_password && typeof new_password === "string" && new_password.trim()) {
        const { data: storeUsers } = await authModel.getStoreUsers(lic.store_id);
        const ownerUser = (storeUsers || []).find((u) => u.role === "owner") || storeUsers?.[0];
        if (ownerUser) {
          const salt = await bcrypt.genSalt(10);
          const hashedPassword = await bcrypt.hash(new_password.trim(), salt);
          await authModel.updateUser(ownerUser.id, { password: hashedPassword });
        }
      }

      // Sinkronkan nama/HP pemilik ke tabel stores agar tetap tersimpan di Supabase meski kolom buyer_* belum dimigrasi
      if (lic.store_id && (buyer_name !== undefined || buyer_phone !== undefined)) {
        const storePatch = {};
        if (buyer_name !== undefined) storePatch.owner_name = buyer_name ? buyer_name.trim() : null;
        if (buyer_phone !== undefined) storePatch.phone = buyer_phone ? buyer_phone.trim() : null;
        if (Object.keys(storePatch).length > 0) {
          await storeModel.updateStore(lic.store_id, storePatch);
        }
      }

      const enriched = {
        ...updated,
        buyer_name: updated.buyer_name || buyer_name?.trim() || updated.stores?.owner_name || null,
        buyer_phone: updated.buyer_phone || buyer_phone?.trim() || updated.stores?.phone || null,
        buyer_email: updated.buyer_email || buyer_email?.trim() || lic.buyer_email || null,
        buyer_initial_password:
          updated.buyer_initial_password ||
          (new_password && typeof new_password === "string" && new_password.trim() ? new_password.trim() : null) ||
          lic.buyer_initial_password ||
          null,
      };

      return wrapper.response(res, 200, "Data lisensi dan perangkat berhasil diperbarui!", enriched);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  toggleLicenseStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { is_active } = req.body;

      const { data: lic, error: findErr } = await licenseModel.findById(id);
      if (findErr || !lic) {
        return wrapper.response(res, 404, "Lisensi tidak ditemukan");
      }

      const nextStatus = is_active !== undefined ? (is_active ? 1 : 0) : lic.is_active ? 0 : 1;
      const { data: updated, error } = await licenseModel.updateLicense(id, {
        is_active: nextStatus,
        updated_at: new Date().toISOString(),
      });

      if (error) {
        return wrapper.response(res, 400, "Gagal memperbarui status lisensi");
      }

      return wrapper.response(res, 200, `Lisensi berhasil ${nextStatus ? "diaktifkan" : "dinonaktifkan (diblokir)"}`, updated);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  unbindDevice: async (req, res) => {
    try {
      const { id } = req.params;
      const { data: lic, error: findErr } = await licenseModel.findById(id);
      if (findErr || !lic) {
        return wrapper.response(res, 404, "Lisensi tidak ditemukan");
      }

      const { data: updated, error } = await licenseModel.updateLicense(id, {
        device_id: null,
        device_name: null,
        device_model: null,
        activated_at: null,
        deactivation_count: (lic.deactivation_count || 0) + 1,
        updated_at: new Date().toISOString(),
      });

      if (error) {
        return wrapper.response(res, 400, "Gagal melepaskan perangkat");
      }

      return wrapper.response(res, 200, "Perangkat HP berhasil dilepas dari lisensi ini. Pembeli siap aktivasi di HP baru.", updated);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  deleteLicense: async (req, res) => {
    try {
      const { id } = req.params;
      const { data: lic, error: findErr } = await licenseModel.findById(id);
      if (findErr || !lic) {
        return wrapper.response(res, 404, "Lisensi tidak ditemukan");
      }

      const { error } = await licenseModel.deleteLicense(id);
      if (error) {
        return wrapper.response(res, 400, "Gagal menghapus lisensi");
      }

      return wrapper.response(res, 200, "Lisensi berhasil dihapus");
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  createShopeeBuyerLicense: async (req, res) => {
    try {
      const {
        shopeeOrderId,
        buyerName,
        buyerPhone,
        buyerEmail,
        buyerPassword,
        storeName,
        businessMode,
        planType,
        apkDownloadUrl,
        notes,
      } = req.body;

      if (!buyerName || !shopeeOrderId) {
        return wrapper.response(res, 400, "Nama Pembeli dan No. Pesanan Shopee wajib diisi");
      }

      // 1. Calculate Expiry Date
      let expiresAt = null;
      let planDisplayName = "Lifetime (Sekali Beli Selamanya)";
      const selectedPlan = planType || "enterprise_lifetime";

      if (selectedPlan === "starter_monthly") {
        const d = new Date();
        d.setDate(d.getDate() + 30);
        expiresAt = d.toISOString();
        planDisplayName = "Paket Bulanan (30 Hari)";
      } else if (selectedPlan === "pro_yearly") {
        const d = new Date();
        d.setDate(d.getDate() + 365);
        expiresAt = d.toISOString();
        planDisplayName = "Paket Tahunan (1 Tahun)";
      }

      // 2. Create Store for Buyer
      const finalStoreName = storeName || `Toko ${buyerName}`;
      const { data: store, error: storeErr } = await authModel.createStore({
        name: finalStoreName,
        owner_name: buyerName,
        phone: buyerPhone || null,
        business_mode: businessMode || "retail",
        receipt_header: `SELAMAT DATANG DI ${finalStoreName.toUpperCase()}`,
        receipt_footer: "Terima kasih atas kunjungan Anda!",
      });

      if (storeErr || !store) {
        return wrapper.response(res, 500, "Gagal membuat toko pembeli: " + (storeErr?.message || "Error"));
      }

      // 3. Create Owner User for Buyer
      const cleanName = buyerName.toLowerCase().replace(/[^a-z0-9]/g, "");
      const cleanOrder = shopeeOrderId.toLowerCase().slice(-4);
      const finalEmail = (buyerEmail && buyerEmail.trim()) || `${cleanName}${cleanOrder}@poskasir.id`;
      const initialPassword =
        (buyerPassword && buyerPassword.trim()) || `Kasir${Math.floor(1000 + Math.random() * 9000)}!`;

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(initialPassword, salt);

      const { data: buyerUser, error: userErr } = await authModel.createUser({
        store_id: store.id,
        name: buyerName,
        email: finalEmail,
        password: hashedPassword,
        role: "owner",
        pin_code: "123456",
        permissions: { all: true },
      });

      if (userErr || !buyerUser) {
        return wrapper.response(res, 500, "Gagal membuat akun login pembeli: " + (userErr?.message || "Error"));
      }

      // 4. Generate Unique License Key
      const part1 = crypto.randomBytes(3).toString("hex").toUpperCase();
      const part2 = crypto.randomBytes(3).toString("hex").toUpperCase();
      const licenseKey = `POS-${new Date().getFullYear()}-${part1}-${part2}`;

      // 5. Insert License Record
      const { data: license, error: licErr } = await licenseModel.createLicense({
        store_id: store.id,
        license_key: licenseKey,
        buyer_name: buyerName,
        buyer_phone: buyerPhone || null,
        buyer_email: finalEmail,
        buyer_initial_password: initialPassword,
        shopee_order_id: shopeeOrderId,
        plan_type: selectedPlan,
        expires_at: expiresAt,
        notes: notes || `Pesanan Shopee: ${shopeeOrderId}`,
        is_active: 1,
      });

      if (licErr) {
        return wrapper.response(res, 500, "Gagal menyimpan lisensi: " + licErr.message);
      }

      // 6. Generate Shopee Chat Message Template
      const apkLink = apkDownloadUrl || "https://drive.google.com/uc?export=download&id=YOUR_APK_LINK";
      const chatTemplate = `Halo Kak ${buyerName}! 🙏
Terima kasih banyak telah berbelanja Aplikasi Kasir POS di toko kami di Shopee!

Berikut akses dan lisensi resmi aplikasi kasir Anda:
==================================
📦 Link Download APK:
${apkLink}

🔑 KODE AKTIVASI LISENSI:
${licenseKey}

👤 Email Akun Kasir:
${finalEmail}

🔒 Password Login:
${initialPassword}
(PIN Kasir default: 123456)

⏱️ Paket: ${planDisplayName}
==================================

📋 PANDUAN PENGGUNAAN:
1. Download file APK melalui link di atas, lalu install di HP Android Kakak.
2. Buka aplikasi, masukkan KODE AKTIVASI LISENSI di atas saat pertama kali buka.
3. Masuk menggunakan Email dan Password yang tertera.
4. Aplikasi kasir siap digunakan untuk transaksi dan cetak struk Bluetooth!

*Catatan: Lisensi ini terikat khusus pada smartphone Android Kakak. Jika nanti Kakak ganti HP baru, cukup chat kami di Shopee untuk dibantu reset lisensi gratis.*

Jika ada kendala instalasi, silakan langsung balas chat ini ya kak. Kami siap membantu sampai lancar! Terima kasih banyak ⭐⭐⭐⭐⭐`;

      return wrapper.response(res, 201, "Lisensi pembeli Shopee berhasil dibuat!", {
        license,
        store,
        user: {
          id: buyerUser.id,
          name: buyerUser.name,
          email: finalEmail,
          initialPassword,
        },
        chatTemplate,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  extendLicense: async (req, res) => {
    try {
      const { id } = req.params;
      const { planType, additionalDays } = req.body;

      const { data: dbLic, error: findErr } = await licenseModel.findById(id);
      if (findErr || !dbLic) {
        return wrapper.response(res, 404, "Lisensi tidak ditemukan");
      }

      let newExpiresAt = null;
      let newPlan = planType || dbLic.plan_type;

      if (newPlan === "enterprise_lifetime") {
        newExpiresAt = null;
      } else {
        const baseDate = dbLic.expires_at && new Date(dbLic.expires_at) > new Date() ? new Date(dbLic.expires_at) : new Date();
        const days = Number(additionalDays) || (newPlan === "starter_monthly" ? 30 : 365);
        baseDate.setDate(baseDate.getDate() + days);
        newExpiresAt = baseDate.toISOString();
      }

      const { data: updated, error } = await licenseModel.updateLicense(id, {
        plan_type: newPlan,
        expires_at: newExpiresAt,
        is_active: 1,
        updated_at: new Date().toISOString(),
      });

      if (error) {
        return wrapper.response(res, 400, "Gagal memperpanjang masa aktif lisensi");
      }

      return wrapper.response(res, 200, "Masa aktif lisensi berhasil diperpanjang!", updated);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },
};
