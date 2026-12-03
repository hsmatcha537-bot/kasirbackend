const express = require("express");
const Router = express.Router();
const reportController = require("../controllers/report");
const { authentication } = require("../middleware/auth");

Router.get("/dashboard", authentication, reportController.getExecutiveDashboard);
Router.get("/sales", authentication, reportController.getSalesReport);
Router.get("/products", authentication, reportController.getProductPerformanceReport);
Router.get("/profit-loss", authentication, reportController.getProfitLossReport);
Router.get("/shifts", authentication, reportController.getShiftHistoryReport);

module.exports = Router;
