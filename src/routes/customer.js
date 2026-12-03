const express = require("express");
const Router = express.Router();
const customerController = require("../controllers/customer");
const { authentication } = require("../middleware/auth");

Router.get("/", authentication, customerController.getCustomers);
Router.post("/", authentication, customerController.createCustomer);
Router.get("/rfm", authentication, customerController.getRFMAnalysis);
Router.get("/debts", authentication, customerController.getDebts);
Router.post("/debts/pay", authentication, customerController.payDebt);
Router.get("/detail/:id", authentication, customerController.getCustomerDetail);

module.exports = Router;
