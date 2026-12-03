const express = require("express");
const Router = express.Router();
const authController = require("../controllers/auth");
const { authentication, checkRole } = require("../middleware/auth");

Router.post("/register", authController.register);
Router.post("/login", authController.login);
Router.get("/profile", authentication, authController.getProfile);
Router.get("/users", authentication, checkRole(["owner", "admin"]), authController.getStoreUsers);
Router.post("/users", authentication, checkRole(["owner", "admin"]), authController.addUser);
Router.put("/users/:id", authentication, checkRole(["owner", "admin"]), authController.updateUser);
Router.patch("/users/:id/status", authentication, checkRole(["owner", "admin"]), authController.toggleUserStatus);
Router.delete("/users/:id", authentication, checkRole(["owner", "admin"]), authController.deleteUser);

module.exports = Router;
