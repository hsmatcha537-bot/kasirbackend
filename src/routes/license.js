const express = require("express");
const Router = express.Router();
const licenseController = require("../controllers/license");
const { authentication, checkRole } = require("../middleware/auth");

Router.get("/", authentication, checkRole(["owner", "admin"]), licenseController.getLicenses);
Router.post("/shopee-order", authentication, checkRole(["owner", "admin"]), licenseController.createShopeeBuyerLicense);
Router.post("/generate", authentication, checkRole(["owner", "admin"]), licenseController.generateLicense);
Router.post("/:id/extend", authentication, checkRole(["owner", "admin"]), licenseController.extendLicense);
Router.put("/:id", authentication, checkRole(["owner", "admin"]), licenseController.updateLicenseDetails);
Router.patch("/:id", authentication, checkRole(["owner", "admin"]), licenseController.updateLicenseDetails);
Router.patch("/:id/status", authentication, checkRole(["owner", "admin"]), licenseController.toggleLicenseStatus);
Router.post("/:id/unbind", authentication, checkRole(["owner", "admin"]), licenseController.unbindDevice);
Router.delete("/:id", authentication, checkRole(["owner", "admin"]), licenseController.deleteLicense);
Router.post("/activate", licenseController.activateDevice);
Router.get("/verify", licenseController.verifyDevice);
Router.post("/transfer", licenseController.transferDevice);

module.exports = Router;
