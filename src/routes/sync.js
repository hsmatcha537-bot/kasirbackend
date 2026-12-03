const express = require("express");
const Router = express.Router();
const syncController = require("../controllers/sync");
const { authentication } = require("../middleware/auth");
const upload = require("../middleware/uploadFile");

// Pull master data for offline caching
Router.get("/pull", authentication, syncController.pullMasterData);

// Push offline transactions when online
Router.post("/push-transactions", authentication, syncController.pushTransactions);

// Sync & Anti-Data-Hilang: Auto Snapshot + Cloud Sync
Router.post("/cloud-sync", authentication, syncController.cloudSync);

// Download database file langsung
Router.get("/download-db", authentication, syncController.downloadDbFile);

// Backup & Restore
Router.post("/backup", authentication, upload.single("backupFile"), syncController.uploadBackup);
Router.get("/backups", authentication, syncController.getBackups);
Router.get("/backup/latest", authentication, syncController.getLatestBackup);

module.exports = Router;
