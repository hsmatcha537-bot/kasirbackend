const express = require("express");
const Router = express.Router();
const supplierController = require("../controllers/supplier");
const { authentication, checkPermission } = require("../middleware/auth");

Router.get("/", authentication, supplierController.getSuppliers);
Router.post("/", authentication, checkPermission("manage_suppliers"), supplierController.createSupplier);
Router.get("/po", authentication, supplierController.getPurchaseOrders);
Router.post("/po", authentication, checkPermission("manage_suppliers"), supplierController.createPurchaseOrder);
Router.post("/po/:id/receive", authentication, checkPermission("manage_suppliers"), supplierController.receivePurchaseOrder);

module.exports = Router;
