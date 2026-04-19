const { supabase } = require('../../lib/supabase');

/**
 * Requires `Authorization: Bearer <supabase_access_token>`.
 * Attaches `req.user`, `req.agent`, `req.accessToken`.
 */
async function requireAgent(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return res.status(401).json({ error: 'Missing authorization token' });
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData?.user) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }

    const { data: agent, error: agentErr } = await supabase
      .from('agents')
      .select('id, agency_id, name, role')
      .eq('id', userData.user.id)
      .single();

    if (agentErr || !agent) {
      return res.status(403).json({ error: 'No agent profile for this account' });
    }

    if (!agent.agency_id) {
      return res.status(403).json({ error: 'Agent is not assigned to an agency' });
    }

    req.user = userData.user;
    req.agent = agent;
    req.accessToken = token;
    next();
  } catch (e) {
    next(e);
  }
}

module.exports = { requireAgent };
