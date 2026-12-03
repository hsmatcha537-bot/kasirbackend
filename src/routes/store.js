const express = require("express");
const Router = express.Router();
const storeController = require("../controllers/store");
const { authentication, checkRole } = require("../middleware/auth");

Router.get("/settings", authentication, storeController.getStoreSettings);
Router.put("/settings", authentication, checkRole(["owner", "admin"]), storeController.updateStoreSettings);

module.exports = Router;
