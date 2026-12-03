const express = require("express");
const Router = express.Router();
const preorderController = require("../controllers/preorder");
const { authentication } = require("../middleware/auth");

Router.post("/", authentication, preorderController.createPreOrder);
Router.get("/", authentication, preorderController.getAllPreOrders);
Router.patch("/:id/status", authentication, preorderController.updateStatus);

module.exports = Router;
