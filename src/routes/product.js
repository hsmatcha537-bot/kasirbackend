const express = require("express");
const Router = express.Router();
const productController = require("../controllers/product");
const { authentication, checkPermission } = require("../middleware/auth");

// Categories
Router.get("/categories", authentication, productController.getCategories);
Router.post("/categories", authentication, checkPermission("manage_products"), productController.createCategory);

// Products
Router.get("/", authentication, productController.getAllProducts);
Router.get("/detail/:id", authentication, productController.getProductById);
Router.post("/", authentication, checkPermission("manage_products"), productController.createProduct);
Router.put("/:id", authentication, checkPermission("manage_products"), productController.updateProduct);
Router.delete("/:id", authentication, checkPermission("manage_products"), productController.deleteProduct);

// Stock & Batches
Router.post("/stock/adjust", authentication, checkPermission("manage_stock"), productController.adjustStock);
Router.get("/stock/mutations", authentication, productController.getStockMutations);
Router.get("/stock/expiring-batches", authentication, productController.getExpiringBatches);

module.exports = Router;
