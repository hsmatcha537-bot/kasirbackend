const subscriptionModel = require("../models/subscription");
const licenseModel = require("../models/license");
const { snap } = require("../config/midtrans");
const { generateLicenseKey } = require("../utils/generateKeys");
const wrapper = require("../utils/wrapper");

module.exports = {
  getPlans: async (req, res) => {
    try {
      const { data: plans, error } = await subscriptionModel.getPlans();
      if (error) {
        return wrapper.response(res, 400, error.message);
      }
      return wrapper.response(res, 200, "Berhasil mengambil daftar paket langganan", plans);
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  getCurrentSubscription: async (req, res) => {
    try {
      const storeId = req.user.storeId;
      const { data: sub, error } = await subscriptionModel.getStoreActiveSubscription(storeId);
      if (error && error.code !== "PGRST116") {
        return wrapper.response(res, 400, error.message);
      }

      // Check if expired
      let isExpired = false;
      if (sub && sub.end_date && sub.subscription_plans.billing_cycle !== "lifetime") {
        isExpired = new Date(sub.end_date) < new Date();
      }

      return wrapper.response(res, 200, "Status langganan toko saat ini", {
        subscription: sub || null,
        isExpired,
        hasActivePlan: !!sub && !isExpired && sub.status === "active",
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Internal server error");
    }
  },

  createCheckout: async (req, res) => {
    try {
      const { planId } = req.body;
      const storeId = req.user.storeId;

      if (!planId) {
        return wrapper.response(res, 400, "ID paket langganan wajib diisi");
      }

      const { data: plan, error: planError } = await subscriptionModel.getPlanById(planId);
      if (planError || !plan) {
        return wrapper.response(res, 404, "Paket langganan tidak ditemukan");
      }

      const orderId = `SUB-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const grossAmount = Math.round(Number(plan.price));

      // Midtrans parameter
      const parameter = {
        transaction_details: {
          order_id: orderId,
          gross_amount: grossAmount,
        },
        customer_details: {
          first_name: req.user.email,
          email: req.user.email,
        },
        item_details: [
          {
            id: plan.id,
            price: grossAmount,
            quantity: 1,
            name: plan.name,
          },
        ],
      };

      const snapTransaction = await snap.createTransaction(parameter);

      // Save payment transaction record
      await subscriptionModel.createPaymentTransaction({
        store_id: storeId,
        order_id: orderId,
        amount: grossAmount,
        transaction_status: "pending",
        snap_token: snapTransaction.token,
        payment_url: snapTransaction.redirect_url,
        payload: { planId: plan.id, planCode: plan.code, billingCycle: plan.billing_cycle },
      });

      return wrapper.response(res, 201, "Transaksi pembayaran berhasil dibuat", {
        orderId,
        amount: grossAmount,
        snapToken: snapTransaction.token,
        paymentUrl: snapTransaction.redirect_url,
      });
    } catch (error) {
      return wrapper.response(res, 500, error.message || "Gagal membuat transaksi pembayaran Midtrans");
    }
  },

  handleMidtransWebhook: async (req, res) => {
    try {
      const notification = req.body;
      const orderId = notification.order_id;
      const transactionStatus = notification.transaction_status;
      const fraudStatus = notification.fraud_status;

      let paymentStatus = "pending";
      if (transactionStatus === "capture") {
        if (fraudStatus === "challenge") {
          paymentStatus = "challenge";
        } else if (fraudStatus === "accept") {
          paymentStatus = "success";
        }
      } else if (transactionStatus === "settlement") {
        paymentStatus = "success";
      } else if (["cancel", "deny", "expire"].includes(transactionStatus)) {
        paymentStatus = "failed";
      } else if (transactionStatus === "pending") {
        paymentStatus = "pending";
      }

      // Update payment transaction
      const { data: paymentRecord } = await subscriptionModel.updatePaymentTransaction(orderId, {
        transaction_status: paymentStatus,
        payment_type: notification.payment_type || null,
        paid_at: paymentStatus === "success" ? new Date().toISOString() : null,
      });

      // If success, activate subscription and generate device licenses
      if (paymentStatus === "success" && paymentRecord) {
        const planId = paymentRecord.payload?.planId;
        const { data: plan } = await subscriptionModel.getPlanById(planId);

        let startDate = new Date();
        let endDate = new Date();

        if (plan.billing_cycle === "monthly") {
          endDate.setMonth(endDate.getMonth() + 1);
        } else if (plan.billing_cycle === "yearly") {
          endDate.setFullYear(endDate.getFullYear() + 1);
        } else if (plan.billing_cycle === "lifetime") {
          endDate.setFullYear(endDate.getFullYear() + 99);
        }

        // Create or update subscription
        await subscriptionModel.createSubscription({
          store_id: paymentRecord.store_id,
          plan_id: plan.id,
          status: "active",
          start_date: startDate.toISOString(),
          end_date: endDate.toISOString(),
          payment_order_id: orderId,
        });

        // Generate licenses based on max_devices
        for (let i = 0; i < (plan.max_devices || 1); i++) {
          const licenseKey = generateLicenseKey(paymentRecord.store_id);
          await licenseModel.createLicense({
            store_id: paymentRecord.store_id,
            license_key: licenseKey,
            is_active: true,
          });
        }
      }

      return res.status(200).json({ status: "OK", message: "Notification handled" });
    } catch (error) {
      console.error("Midtrans Webhook Error:", error);
      return res.status(500).json({ status: "Error", message: error.message });
    }
  },
};
