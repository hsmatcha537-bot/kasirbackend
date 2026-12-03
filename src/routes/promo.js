const express = require("express");
const Router = express.Router();
const promoController = require("../controllers/promo");
const { authentication, checkPermission } = require("../middleware/auth");

Router.get("/", authentication, promoController.getPromotions);
Router.post("/", authentication, checkPermission("manage_promos"), promoController.createPromo);
Router.put("/:id", authentication, checkPermission("manage_promos"), promoController.updatePromo);
Router.delete("/:id", authentication, checkPermission("manage_promos"), promoController.deletePromo);

module.exports = Router;
