const jwt = require("jsonwebtoken");
const wrapper = require("../utils/wrapper");

module.exports = {
  authentication: async (req, res, next) => {
    try {
      let token = req.headers.authorization;
      if (!token) {
        return wrapper.response(res, 401, "Token otentikasi tidak ditemukan. Silakan login terlebih dahulu.");
      }

      if (token.startsWith("Bearer ")) {
        token = token.slice(7);
      }

      jwt.verify(token, process.env.ACCESS_KEYS || "kasir_pos_super_secret_access_key_2026", (err, decoded) => {
        if (err) {
          return wrapper.response(res, 403, "Token tidak valid atau telah kadaluarsa: " + err.message);
        }
        req.user = decoded; // { userId, storeId, role, email, permissions }
        next();
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  checkRole: (allowedRoles = []) => {
    return (req, res, next) => {
      if (!req.user || !allowedRoles.map((r) => r.toLowerCase()).includes(req.user.role.toLowerCase())) {
        return wrapper.response(
          res,
          403,
          `Akses ditolak. Endpoint ini hanya untuk role: ${allowedRoles.join(", ")}`
        );
      }
      next();
    };
  },

  checkPermission: (permissionKey) => {
    return (req, res, next) => {
      if (req.user.role.toLowerCase() === "owner" || req.user.role.toLowerCase() === "admin") {
        return next();
      }
      const permissions = req.user.permissions || {};
      if (!permissions[permissionKey]) {
        return wrapper.response(
          res,
          403,
          `Akses ditolak. Anda tidak memiliki izin [${permissionKey}]`
        );
      }
      next();
    };
  },
};
