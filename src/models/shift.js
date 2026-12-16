const supabase = require("../config/supabase");
const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");

module.exports = {
  getCurrentOpenShift: async (storeId, userId) => {
    try {
      const { data: cloudShift, error } = await supabase
        .from("cashier_shifts")
        .select("*")
        .eq("store_id", storeId)
        .eq("user_id", userId)
        .eq("status", "open")
        .order("opened_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error) {
        if (cloudShift) return { data: cloudShift, error: null };
        const localOnly = db.prepare("SELECT * FROM cashier_shifts WHERE store_id = ? AND user_id = ? AND status = 'open' ORDER BY opened_at DESC LIMIT 1").get(storeId, userId);
        return { data: localOnly || null, error: null };
      }

      const shift = db.prepare("SELECT * FROM cashier_shifts WHERE store_id = ? AND user_id = ? AND status = 'open' ORDER BY opened_at DESC LIMIT 1").get(storeId, userId);
      return { data: shift || null, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  openShift: async (data) => {
    try {
      const id = data.id || uuidv4();
      const payload = {
        id,
        store_id: data.store_id,
        user_id: data.user_id || null,
        device_id: data.device_id || null,
        opening_cash: Number(data.opening_cash) || 0,
        status: "open",
        opened_at: data.opened_at || new Date().toISOString(),
        notes: data.notes || null,
      };

      const { data: cloudShift, error } = await supabase
        .from("cashier_shifts")
        .insert(payload)
        .select()
        .single();

      try {
        db.prepare(`
          INSERT INTO cashier_shifts (id, store_id, user_id, device_id, opening_cash, status, opened_at, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          payload.store_id,
          payload.user_id,
          payload.device_id,
          payload.opening_cash,
          payload.status,
          payload.opened_at,
          payload.notes
        );
      } catch (e) {}

      if (!error && cloudShift) {
        return { data: cloudShift, error: null };
      }

      const shift = db.prepare("SELECT * FROM cashier_shifts WHERE id = ?").get(id);
      return { data: shift || payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  closeShift: async (id, updateData) => {
    try {
      const { data: cloudShift, error } = await supabase
        .from("cashier_shifts")
        .update(updateData)
        .eq("id", id)
        .select()
        .single();

      let localShift = null;
      try {
        const keys = Object.keys(updateData);
        if (keys.length > 0) {
          const setClause = keys.map((k) => `${k} = ?`).join(", ");
          const values = Object.values(updateData);
          values.push(id);
          db.prepare(`UPDATE cashier_shifts SET ${setClause} WHERE id = ?`).run(...values);
        }
        localShift = db.prepare("SELECT * FROM cashier_shifts WHERE id = ?").get(id);
      } catch (e) {}

      if (!error && cloudShift) {
        return { data: cloudShift, error: null };
      }
      return { data: localShift, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getShiftById: async (id, storeId) => {
    try {
      const { data: cloudShift, error } = await supabase
        .from("cashier_shifts")
        .select("*, users(id, name), expenses(*)")
        .eq("id", id)
        .eq("store_id", storeId)
        .maybeSingle();

      if (!error && cloudShift) {
        return { data: cloudShift, error: null };
      }

      const shift = db.prepare("SELECT * FROM cashier_shifts WHERE id = ? AND store_id = ?").get(id, storeId);
      if (!shift) return { data: null, error: null };
      shift.users = shift.user_id ? db.prepare("SELECT id, name FROM users WHERE id = ?").get(shift.user_id) : null;
      shift.expenses = db.prepare("SELECT * FROM expenses WHERE shift_id = ?").all(id);
      return { data: shift, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getShiftTransactions: async (shiftId) => {
    try {
      const { data: cloudTxs, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("shift_id", shiftId);

      if (!error && cloudTxs) {
        return { data: cloudTxs, error: null };
      }

      const txs = db.prepare("SELECT * FROM transactions WHERE shift_id = ?").all(shiftId);
      return { data: txs, error: null };
    } catch (error) {
      return { data: [], error };
    }
  },

  // Expenses
  createExpense: async (data) => {
    try {
      const id = data.id || uuidv4();
      const payload = {
        id,
        store_id: data.store_id,
        shift_id: data.shift_id || null,
        category_id: data.category_id || null,
        amount: Number(data.amount),
        payment_method: data.payment_method || "kas_laci",
        receipt_image_url: data.receipt_image_url || null,
        notes: data.notes || null,
        user_id: data.user_id || null,
      };

      const { data: cloudExp, error } = await supabase
        .from("expenses")
        .insert(payload)
        .select()
        .single();

      try {
        db.prepare(`
          INSERT INTO expenses (id, store_id, shift_id, category_id, amount, payment_method, receipt_image_url, notes, user_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          payload.store_id,
          payload.shift_id,
          payload.category_id,
          payload.amount,
          payload.payment_method,
          payload.receipt_image_url,
          payload.notes,
          payload.user_id
        );
      } catch (e) {}

      if (!error && cloudExp) {
        return { data: cloudExp, error: null };
      }

      const exp = db.prepare("SELECT * FROM expenses WHERE id = ?").get(id);
      return { data: exp || payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getExpenses: async (storeId, shiftId = null) => {
    try {
      let query = supabase
        .from("expenses")
        .select("*, expense_categories(name), users(name)")
        .eq("store_id", storeId)
        .order("created_at", { ascending: false });

      if (shiftId) {
        query = query.eq("shift_id", shiftId);
      }

      const { data: cloudExps, error } = await query;
      if (!error && cloudExps) {
        const formatted = cloudExps.map((e) => ({
          ...e,
          category_name: e.expense_categories?.name,
          user_name: e.users?.name,
        }));
        return { data: formatted, error: null };
      }

      let sqlQuery = `
        SELECT e.*, c.name as category_name, u.name as user_name
        FROM expenses e
        LEFT JOIN expense_categories c ON e.category_id = c.id
        LEFT JOIN users u ON e.user_id = u.id
        WHERE e.store_id = ?
      `;
      const params = [storeId];
      if (shiftId) {
        sqlQuery += " AND e.shift_id = ?";
        params.push(shiftId);
      }
      sqlQuery += " ORDER BY e.created_at DESC";
      const expenses = db.prepare(sqlQuery).all(...params);
      return { data: expenses, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  createExpenseCategory: async (data) => {
    try {
      const id = data.id || uuidv4();
      const payload = { id, store_id: data.store_id, name: data.name };
      const { data: cloudCat, error } = await supabase.from("expense_categories").insert(payload).select().single();
      try {
        db.prepare("INSERT INTO expense_categories (id, store_id, name) VALUES (?, ?, ?)").run(id, data.store_id, data.name);
      } catch (e) {}
      if (!error && cloudCat) return { data: cloudCat, error: null };
      const cat = db.prepare("SELECT * FROM expense_categories WHERE id = ?").get(id);
      return { data: cat || payload, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getExpenseCategories: async (storeId) => {
    try {
      const { data: cloudCats, error } = await supabase
        .from("expense_categories")
        .select("*")
        .eq("store_id", storeId);

      if (!error && cloudCats) {
        return { data: cloudCats, error: null };
      }

      const categories = db.prepare("SELECT * FROM expense_categories WHERE store_id = ?").all(storeId);
      return { data: categories, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  getActiveStoreShifts: async (storeId) => {
    try {
      const { data: cloudShifts, error } = await supabase
        .from("cashier_shifts")
        .select("*, users(name, email, role)")
        .eq("store_id", storeId)
        .eq("status", "open")
        .order("opened_at", { ascending: false });

      if (!error && cloudShifts) {
        for (const s of cloudShifts) {
          s.user_name = s.users?.name;
          s.user_email = s.users?.email;
          s.user_role = s.users?.role;
          const { data: shiftTxs } = await supabase
            .from("transactions")
            .select("grand_total")
            .eq("shift_id", s.id)
            .eq("status", "completed");
          s.tx_count = (shiftTxs || []).length;
          s.current_sales = (shiftTxs || []).reduce((acc, t) => acc + Number(t.grand_total || 0), 0);
        }
        return { data: cloudShifts, error: null };
      }

      const shifts = db.prepare(`
        SELECT s.*, u.name as user_name, u.email as user_email, u.role as user_role
        FROM cashier_shifts s
        LEFT JOIN users u ON s.user_id = u.id
        WHERE s.store_id = ? AND s.status = 'open'
        ORDER BY s.opened_at DESC
      `).all(storeId);

      shifts.forEach((s) => {
        const stats = db.prepare(`
          SELECT COUNT(*) as tx_count, COALESCE(SUM(grand_total), 0) as total_sales
          FROM transactions
          WHERE shift_id = ? AND status = 'completed'
        `).get(s.id);
        s.tx_count = stats?.tx_count || 0;
        s.current_sales = stats?.total_sales || 0;
      });

      return { data: shifts, error: null };
    } catch (error) {
      return { data: [], error };
    }
  },
};
