const supabase = require("../config/supabase");
const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  createTransaction: async (data) => {
    try {
      const id = data.id || uuidv4();
      const itemsArr = typeof data.items === "string" ? JSON.parse(data.items || "[]") : data.items || [];
      const detailsObj = typeof data.payment_details === "string" ? JSON.parse(data.payment_details || "{}") : data.payment_details || {};

      const cloudPayload = {
        id,
        store_id: data.store_id,
        shift_id: data.shift_id || null,
        invoice_number: data.invoice_number,
        customer_id: data.customer_id || null,
        user_id: data.user_id || null,
        device_id: data.device_id || null,
        items: itemsArr,
        subtotal: Number(data.subtotal) || 0,
        discount_type: data.discount_type || "nominal",
        discount_value: Number(data.discount_value) || 0,
        total_discount: Number(data.total_discount) || 0,
        tax_amount: Number(data.tax_amount) || 0,
        service_charge: Number(data.service_charge) || 0,
        shipping_cost: Number(data.shipping_cost) || 0,
        grand_total: Number(data.grand_total) || 0,
        payment_method: data.payment_method || "tunai",
        payment_details: detailsObj,
        paid_amount: Number(data.paid_amount) || 0,
        change_amount: Number(data.change_amount) || 0,
        status: data.status || "completed",
        notes: data.notes || null,
      };

      const { data: cloudTx, error } = await supabase
        .from("transactions")
        .insert(cloudPayload)
        .select()
        .single();

      try {
        db.prepare(`
          INSERT INTO transactions (id, store_id, shift_id, invoice_number, customer_id, user_id, device_id, items, subtotal, discount_type, discount_value, total_discount, tax_amount, service_charge, shipping_cost, grand_total, payment_method, payment_details, paid_amount, change_amount, status, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          cloudPayload.store_id,
          cloudPayload.shift_id,
          cloudPayload.invoice_number,
          cloudPayload.customer_id,
          cloudPayload.user_id,
          cloudPayload.device_id,
          JSON.stringify(itemsArr),
          cloudPayload.subtotal,
          cloudPayload.discount_type,
          cloudPayload.discount_value,
          cloudPayload.total_discount,
          cloudPayload.tax_amount,
          cloudPayload.service_charge,
          cloudPayload.shipping_cost,
          cloudPayload.grand_total,
          cloudPayload.payment_method,
          JSON.stringify(detailsObj),
          cloudPayload.paid_amount,
          cloudPayload.change_amount,
          cloudPayload.status,
          cloudPayload.notes
        );
      } catch (e) {}

      if (!error && cloudTx) {
        return { data: cloudTx, error: null };
      }

      const tx = db.prepare("SELECT * FROM transactions WHERE id = ?").get(id);
      if (tx && typeof tx.items === "string") {
        try { tx.items = JSON.parse(tx.items); } catch (e) { tx.items = []; }
      }
      return { data: tx || cloudPayload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getTransactionById: async (id, storeId) => {
    try {
      const { data: cloudTx, error } = await supabase
        .from("transactions")
        .select("*, stores(*), users(id, name), customers(*)")
        .eq("id", id)
        .eq("store_id", storeId)
        .maybeSingle();

      if (!error && cloudTx) {
        if (typeof cloudTx.items === "string") {
          try { cloudTx.items = JSON.parse(cloudTx.items); } catch (e) { cloudTx.items = []; }
        }
        return { data: cloudTx, error: null };
      }

      const tx = db.prepare("SELECT * FROM transactions WHERE id = ? AND store_id = ?").get(id, storeId);
      if (!tx) return { data: null, error: null };
      if (typeof tx.items === "string") {
        try { tx.items = JSON.parse(tx.items); } catch (e) { tx.items = []; }
      }
      tx.stores = db.prepare("SELECT * FROM stores WHERE id = ?").get(storeId);
      tx.users = tx.user_id ? db.prepare("SELECT id, name FROM users WHERE id = ?").get(tx.user_id) : null;
      tx.customers = tx.customer_id ? db.prepare("SELECT * FROM customers WHERE id = ?").get(tx.customer_id) : null;
      return { data: tx, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getAllTransactions: async (storeId, offset = 0, limit = 20, status = "", startDate = "", endDate = "") => {
    try {
      let query = supabase
        .from("transactions")
        .select("*, users(id, name), customers(id, name, phone)")
        .eq("store_id", storeId)
        .order("created_at", { ascending: false })
        .range(offset, offset + limit - 1);

      if (status) query = query.eq("status", status);
      if (startDate) query = query.gte("created_at", startDate);
      if (endDate) query = query.lte("created_at", endDate);

      const { data: cloudTxs, error } = await query;
      if (!error && cloudTxs) {
        cloudTxs.forEach((t) => {
          if (typeof t.items === "string") {
            try { t.items = JSON.parse(t.items); } catch (e) { t.items = []; }
          }
        });
        return { data: cloudTxs, error: null };
      }

      let sqlQuery = "SELECT * FROM transactions WHERE store_id = ?";
      const params = [storeId];
      if (status) {
        sqlQuery += " AND status = ?";
        params.push(status);
      }
      if (startDate) {
        sqlQuery += " AND created_at >= ?";
        params.push(startDate);
      }
      if (endDate) {
        sqlQuery += " AND created_at <= ?";
        params.push(endDate);
      }
      sqlQuery += " ORDER BY created_at DESC LIMIT ? OFFSET ?";
      params.push(limit, offset);

      const transactions = db.prepare(sqlQuery).all(...params);
      transactions.forEach((t) => {
        if (typeof t.items === "string") {
          try { t.items = JSON.parse(t.items); } catch (e) { t.items = []; }
        }
        t.users = t.user_id ? db.prepare("SELECT id, name FROM users WHERE id = ?").get(t.user_id) : null;
        t.customers = t.customer_id ? db.prepare("SELECT id, name, phone FROM customers WHERE id = ?").get(t.customer_id) : null;
      });
      return { data: transactions, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getCountTransactions: async (storeId, status = "", startDate = "", endDate = "") => {
    try {
      let query = supabase
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("store_id", storeId);

      if (status) query = query.eq("status", status);
      if (startDate) query = query.gte("created_at", startDate);
      if (endDate) query = query.lte("created_at", endDate);

      const { count, error } = await query;
      if (!error && typeof count === "number") {
        return count;
      }

      let sqlQuery = "SELECT count(*) as count FROM transactions WHERE store_id = ?";
      const params = [storeId];
      if (status) {
        sqlQuery += " AND status = ?";
        params.push(status);
      }
      if (startDate) {
        sqlQuery += " AND created_at >= ?";
        params.push(startDate);
      }
      if (endDate) {
        sqlQuery += " AND created_at <= ?";
        params.push(endDate);
      }
      const res = db.prepare(sqlQuery).get(...params);
      return res.count || 0;
    } catch (error) {
      return 0;
    }
  },

  updateTransactionStatus: async (id, storeId, status) => {
    try {
      const { data: cloudTx, error } = await supabase
        .from("transactions")
        .update({ status })
        .eq("id", id)
        .eq("store_id", storeId)
        .select()
        .single();

      try {
        db.prepare("UPDATE transactions SET status = ? WHERE id = ? AND store_id = ?").run(status, id, storeId);
      } catch (e) {}

      if (!error && cloudTx) return { data: cloudTx, error: null };
      const tx = db.prepare("SELECT * FROM transactions WHERE id = ?").get(id);
      return { data: tx, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  recordCustomerDebt: async (data) => {
    try {
      const id = data.id || uuidv4();
      const payload = {
        id,
        store_id: data.store_id,
        customer_id: data.customer_id,
        transaction_id: data.transaction_id || null,
        total_debt: data.total_debt,
        remaining_debt: data.remaining_debt,
        due_date: data.due_date || null,
        status: data.status || "unpaid",
      };
      const { data: cloudDebt, error } = await supabase.from("customer_debts").insert(payload).select().single();
      try {
        db.prepare(`
          INSERT INTO customer_debts (id, store_id, customer_id, transaction_id, total_debt, remaining_debt, due_date, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, payload.store_id, payload.customer_id, payload.transaction_id, payload.total_debt, payload.remaining_debt, payload.due_date, payload.status);
      } catch (e) {}
      if (!error && cloudDebt) return { data: cloudDebt, error: null };
      const debt = db.prepare("SELECT * FROM customer_debts WHERE id = ?").get(id);
      return { data: debt || payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
