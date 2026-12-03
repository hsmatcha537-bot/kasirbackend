const express = require("express");
const Router = express.Router();
const transactionController = require("../controllers/transaction");
const { authentication, checkPermission } = require("../middleware/auth");

Router.post("/", authentication, transactionController.createTransaction);
Router.get("/", authentication, transactionController.getAllTransactions);
Router.get("/detail/:id", authentication, transactionController.getTransactionDetail);
Router.post("/refund/:id", authentication, checkPermission("refund_transaction"), transactionController.refundTransaction);

module.exports = Router;
