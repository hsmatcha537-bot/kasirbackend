require("dotenv").config();
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const helmet = require("helmet");
const xss = require("xss-clean");
const compression = require("compression");
const path = require("path");
const { initDatabase } = require("./src/config/initDb");

// Pastikan database lokal & tabel terinisialisasi otomatis saat server start
initDatabase();

const routerNavigation = require("./src/routes");

const app = express();
const port = process.env.PORT || 3001;

// Middlewares
app.use(cors());
app.use(morgan("dev"));
app.use(
  helmet({
    crossOriginResourcePolicy: false,
  })
);
app.use(xss());
app.use(compression());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Static file serving for uploads (receipts, backups, logos)
const uploadsPath = process.env.VERCEL ? path.join("/tmp", "uploads") : path.join(__dirname, "uploads");
app.use("/uploads", express.static(uploadsPath));

// Welcome / Health check route
app.get("/", (req, res) => {
  res.status(200).json({
    name: "Kasir Mobile POS Backend Service",
    version: "1.0.0",
    description: "Cloud Backend API Kasir POS dengan Model Subscription & Offline Sync",
    status: "Healthy",
    docs: "/api/health",
  });
});

// API Routes
app.use("/api", routerNavigation);

// 404 Handler
app.use("/*", (req, res) => {
  res.status(404).json({
    status: 404,
    message: "Endpoint Route Not Found!",
    path: req.originalUrl,
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error("Unhandled Error:", err);
  res.status(err.status || 500).json({
    status: err.status || 500,
    message: err.message || "Internal Server Error",
  });
});

if (!process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`====================================================`);
    console.log(`🚀 POS Kasir Server is Running on port ${port}`);
    console.log(`📍 Health Check: http://localhost:${port}/api/health`);
    console.log(`====================================================`);
  });
}

module.exports = app;
