require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseKey = process.env.SUPABASE_KEY || "placeholder-key";
const isPlaceholder =
  !supabaseUrl ||
  supabaseUrl.includes("placeholder") ||
  supabaseUrl.includes("your-project");

let unreachableUntil = 0;

const makeOfflineResponse = (message) =>
  new Response(JSON.stringify({ message, code: "SUPABASE_OFFLINE" }), {
    status: 400,
    headers: { "Content-Type": "application/json" },
  });

const fastFetch = async (url, options = {}) => {
  if (isPlaceholder || Date.now() < unreachableUntil) {
    return makeOfflineResponse("Supabase not configured or temporarily unreachable");
  }
  const timeoutSignal =
    typeof AbortSignal !== "undefined" && AbortSignal.timeout
      ? AbortSignal.timeout(5000)
      : undefined;
  try {
    return await fetch(url, {
      ...options,
      signal: options.signal || timeoutSignal,
    });
  } catch (err) {
    // Cache kegagalan koneksi selama 60 detik agar fallback SQLite instan tanpa menunggu timeout berulang
    unreachableUntil = Date.now() + 60000;
    return makeOfflineResponse(err.message || "Supabase fetch failed");
  }
};

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
  global: {
    fetch: fastFetch,
  },
});

module.exports = supabase;
