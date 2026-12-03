const express = require("express");
const Router = express.Router();
const consignmentController = require("../controllers/consignment");
const { authentication, checkPermission } = require("../middleware/auth");

Router.get("/", authentication, consignmentController.getConsignments);
Router.post("/", authentication, checkPermission("manage_consignment"), consignmentController.createConsignment);
Router.post("/:id/settle", authentication, checkPermission("manage_consignment"), consignmentController.settleConsignment);

module.exports = Router;
