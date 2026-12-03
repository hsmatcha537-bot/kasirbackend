const express = require("express");
const Router = express.Router();

const authRoutes = require("./auth");
const storeRoutes = require("./store");
const subscriptionRoutes = require("./subscription");
const licenseRoutes = require("./license");
const productRoutes = require("./product");
const promoRoutes = require("./promo");
const transactionRoutes = require("./transaction");
const shiftRoutes = require("./shift");
const preorderRoutes = require("./preorder");
const consignmentRoutes = require("./consignment");
const customerRoutes = require("./customer");
const supplierRoutes = require("./supplier");
const reportRoutes = require("./report");
const syncRoutes = require("./sync");

// Base API health check
Router.get("/health", (req, res) => {
  res.status(200).json({
    status: 200,
    message: "POS Kasir Backend API is running smoothly!",
    serverTime: new Date().toISOString(),
  });
});

// Modular Routes Registration
Router.use("/auth", authRoutes);
Router.use("/stores", storeRoutes);
Router.use("/subscriptions", subscriptionRoutes);
Router.use("/licenses", licenseRoutes);
Router.use("/products", productRoutes);
Router.use("/promos", promoRoutes);
Router.use("/transactions", transactionRoutes);
Router.use("/shifts", shiftRoutes);
Router.use("/preorders", preorderRoutes);
Router.use("/consignments", consignmentRoutes);
Router.use("/customers", customerRoutes);
Router.use("/suppliers", supplierRoutes);
Router.use("/reports", reportRoutes);
Router.use("/sync", syncRoutes);

module.exports = Router;
