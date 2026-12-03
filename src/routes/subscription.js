const express = require("express");
const Router = express.Router();
const subscriptionController = require("../controllers/subscription");
const { authentication } = require("../middleware/auth");

Router.get("/plans", subscriptionController.getPlans);
Router.get("/status", authentication, subscriptionController.getCurrentSubscription);
Router.post("/checkout", authentication, subscriptionController.createCheckout);
Router.post("/webhook/midtrans", subscriptionController.handleMidtransWebhook);

module.exports = Router;
