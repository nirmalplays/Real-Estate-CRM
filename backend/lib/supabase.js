const { createClient } = require('@supabase/supabase-js');

// We use the SERVICE ROLE key on the backend to bypass RLS policies
// However, when we perform queries, we will respect the context based on the agent's ID when possible
// Usually we can just pass the user's JWT from the frontend instead.
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.warn("WARNING: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
}

const supabase = createClient(supabaseUrl || 'https://example.supabase.co', supabaseServiceKey || 'stub', {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

// A helper client constructor that allows passing the user's JWT for RLS
function getUserSupabaseClient(token) {
  return createClient(supabaseUrl, supabaseServiceKey, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`
      }
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}

module.exports = {
  supabase,
  getUserSupabaseClient
};
