const express = require("express");
const Router = express.Router();
const shiftController = require("../controllers/shift");
const { authentication, checkRole } = require("../middleware/auth");

Router.get("/current", authentication, shiftController.getCurrentShift);
Router.get("/active-store", authentication, checkRole(["owner", "admin"]), shiftController.getActiveStoreShifts);
Router.post("/:shiftId/force-close", authentication, checkRole(["owner", "admin"]), shiftController.forceCloseShift);
Router.post("/open", authentication, shiftController.openShift);
Router.post("/close", authentication, shiftController.closeShift);

// Expenses
Router.get("/expenses", authentication, shiftController.getExpenses);
Router.post("/expenses", authentication, shiftController.recordExpense);
Router.get("/expense-categories", authentication, shiftController.getExpenseCategories);

module.exports = Router;
