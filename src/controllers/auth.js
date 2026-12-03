const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const authModel = require("../models/auth");
const wrapper = require("../utils/wrapper");

module.exports = {
  register: async (req, res) => {
    try {
      const { storeName, businessMode, name, email, password, phone } = req.body;

      if (!storeName || !name || !email || !password) {
        return wrapper.response(res, 400, "Nama toko, nama pemilik, email, dan password wajib diisi");
      }

      // Check existing user
      const { data: existingUser } = await authModel.findUserByEmail(email);
      if (existingUser) {
        return wrapper.response(res, 409, "Email sudah terdaftar. Silakan gunakan email lain atau login.");
      }

      // 1. Create store
      const { data: store, error: storeError } = await authModel.createStore({
        name: storeName,
        owner_name: name,
        phone: phone || null,
        business_mode: businessMode || "retail",
      });

      if (storeError || !store) {
        return wrapper.response(res, 500, "Gagal membuat toko: " + (storeError?.message || "Unknown error"));
      }

      // 2. Hash password
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      // 3. Create user as Owner
      const { data: user, error: userError } = await authModel.createUser({
        store_id: store.id,
        name,
        email,
        password: hashedPassword,
        role: "owner",
        permissions: { all: true },
      });

      if (userError || !user) {
        return wrapper.response(res, 500, "Gagal mendaftarkan user: " + (userError?.message || "Unknown error"));
      }

      // 4. Generate JWT
      const payload = {
        userId: user.id,
        storeId: store.id,
        role: user.role,
        email: user.email,
        permissions: user.permissions,
      };

      const token = jwt.sign(payload, process.env.ACCESS_KEYS || "kasir_pos_super_secret_access_key_2026", {
        expiresIn: "7d",
      });

      return wrapper.response(res, 201, "Registrasi toko dan akun berhasil!", {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        store,
        token,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  login: async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return wrapper.response(res, 400, "Email dan password wajib diisi");
      }

      const { data: user, error } = await authModel.findUserByEmail(email);
      if (error || !user) {
        return wrapper.response(res, 404, "Akun tidak ditemukan. Pastikan email Anda benar.");
      }

      if (!user.is_active) {
        return wrapper.response(res, 403, "Akun Anda dinonaktifkan oleh administrator toko.");
      }

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return wrapper.response(res, 400, "Password yang Anda masukkan salah.");
      }

      const payload = {
        userId: user.id,
        storeId: user.store_id,
        role: user.role,
        email: user.email,
        permissions: user.permissions,
      };

      const token = jwt.sign(payload, process.env.ACCESS_KEYS || "kasir_pos_super_secret_access_key_2026", {
        expiresIn: "7d",
      });

      return wrapper.response(res, 200, "Login berhasil!", {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          permissions: user.permissions,
        },
        store: user.stores,
        token,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  getProfile: async (req, res) => {
    try {
      const { data: user, error } = await authModel.findUserById(req.user.userId);
      if (error || !user) {
        return wrapper.response(res, 404, "User tidak ditemukan");
      }
      delete user.password;
      return wrapper.response(res, 200, "Berhasil mengambil profil", user);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  addUser: async (req, res) => {
    try {
      const { name, email, password, role, permissions, pin_code } = req.body;
      const storeId = req.user.storeId;

      if (!name || !email || !password) {
        return wrapper.response(res, 400, "Nama, email, dan password user wajib diisi");
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const { data: newUser, error } = await authModel.createUser({
        store_id: storeId,
        name,
        email,
        password: hashedPassword,
        role: role || "cashier",
        permissions: permissions || {},
        pin_code: pin_code || null,
      });

      if (error) {
        return wrapper.response(res, 400, "Gagal membuat user: " + error.message);
      }

      delete newUser.password;
      return wrapper.response(res, 201, "User kasir/staf berhasil ditambahkan", newUser);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  getStoreUsers: async (req, res) => {
    try {
      const { data: users, error } = await authModel.getStoreUsers(req.user.storeId);
      if (error) {
        return wrapper.response(res, 400, error.message);
      }
      return wrapper.response(res, 200, "Berhasil mengambil daftar staf/kasir", users);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  updateUser: async (req, res) => {
    try {
      const { id } = req.params;
      const { name, email, role, permissions, pin_code, password } = req.body;

      const { data: existingUser } = await authModel.findUserById(id);
      if (!existingUser) {
        return wrapper.response(res, 404, "User tidak ditemukan");
      }

      if (existingUser.store_id !== req.user.storeId) {
        return wrapper.response(res, 403, "Anda tidak memiliki akses ke user ini");
      }

      const updateData = {};
      if (name) updateData.name = name;
      if (email) updateData.email = email;
      if (role) updateData.role = role;
      if (pin_code !== undefined) updateData.pin_code = pin_code;
      if (permissions !== undefined) {
        updateData.permissions = typeof permissions === "object" ? JSON.stringify(permissions) : permissions;
      }
      if (password) {
        const salt = await bcrypt.genSalt(10);
        updateData.password = await bcrypt.hash(password, salt);
      }

      const { data: updated, error } = await authModel.updateUser(id, updateData);
      if (error) {
        return wrapper.response(res, 400, "Gagal memperbarui user: " + error.message);
      }

      delete updated.password;
      return wrapper.response(res, 200, "Data user berhasil diperbarui", updated);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  toggleUserStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { is_active } = req.body;

      if (id === req.user.userId) {
        return wrapper.response(res, 400, "Tidak dapat menonaktifkan akun sendiri yang sedang login");
      }

      const { data: existingUser } = await authModel.findUserById(id);
      if (!existingUser) {
        return wrapper.response(res, 404, "User tidak ditemukan");
      }

      if (existingUser.store_id !== req.user.storeId) {
        return wrapper.response(res, 403, "Anda tidak memiliki akses ke user ini");
      }

      const newStatus = is_active !== undefined ? Boolean(is_active) : !existingUser.is_active;

      const { data: updated, error } = await authModel.updateUserStatus(id, newStatus);
      if (error) {
        return wrapper.response(res, 400, "Gagal mengubah status user: " + error.message);
      }

      return wrapper.response(res, 200, `Status user berhasil diubah menjadi ${newStatus ? "Aktif" : "Nonaktif"}`, updated);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  deleteUser: async (req, res) => {
    try {
      const { id } = req.params;

      if (id === req.user.userId) {
        return wrapper.response(res, 400, "Tidak dapat menghapus akun Anda sendiri");
      }

      const { data: existingUser } = await authModel.findUserById(id);
      if (!existingUser) {
        return wrapper.response(res, 404, "User tidak ditemukan");
      }

      if (existingUser.store_id !== req.user.storeId) {
        return wrapper.response(res, 403, "Anda tidak memiliki akses ke user ini");
      }

      if (existingUser.role === "owner") {
        return wrapper.response(res, 400, "Akun Pemilik Toko (Owner) tidak dapat dihapus");
      }

      const { error } = await authModel.deleteUser(id);
      if (error) {
        return wrapper.response(res, 400, "Gagal menghapus user: " + error.message);
      }

      return wrapper.response(res, 200, "User berhasil dihapus");
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },
};
