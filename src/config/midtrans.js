require("dotenv").config();
const midtransClient = require("midtrans-client");

const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
const serverKey = process.env.MIDTRANS_SERVER_KEY || "SB-Mid-server-dtzy_zATxsPLQAvTG5Bz64gd";
const clientKey = process.env.MIDTRANS_CLIENT_KEY || "SB-Mid-client-S-am6aCNI18kw8BD";

const snap = new midtransClient.Snap({
  isProduction,
  serverKey,
  clientKey,
});

const core = new midtransClient.CoreApi({
  isProduction,
  serverKey,
  clientKey,
});

module.exports = { snap, core };
