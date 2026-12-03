const crypto = require("crypto");

module.exports = {
  generateLicenseKey: (storeId = "POS") => {
    // Format: POS-XXXX-XXXX-XXXX-XXXX
    const randomHex = crypto.randomBytes(8).toString("hex").toUpperCase();
    const part1 = randomHex.slice(0, 4);
    const part2 = randomHex.slice(4, 8);
    const part3 = randomHex.slice(8, 12);
    const part4 = randomHex.slice(12, 16);
    return `${storeId.slice(0, 3).toUpperCase()}-${part1}-${part2}-${part3}-${part4}`;
  },
  generateInvoiceNumber: (prefix = "INV") => {
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    return `${prefix}-${dateStr}-${randomSuffix}`;
  },
  generatePoNumber: (prefix = "PO") => {
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    return `${prefix}-${dateStr}-${randomSuffix}`;
  },
};
