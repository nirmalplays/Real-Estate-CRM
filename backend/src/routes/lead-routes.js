const express = require('express');
const router = express.Router();
const { requireAgent } = require('../middleware/auth');
const { supabase } = require('../../lib/supabase');

// GET /api/leads — all leads assigned to the current agent
router.get('/', requireAgent, async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from('leads')
      .select(`
        id, client_name, client_phone, source, status,
        created_at, notes,
        properties(id, title, locality)
      `)
      .eq('assigned_to', req.agent.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json({ data: data || [] });
  } catch (error) {
    next(error);
  }
});

// POST /api/leads — create a new lead for a property
router.post('/', requireAgent, async (req, res, next) => {
  try {
    const {
      client_name,
      client_phone,
      source = 'manual',
      status = 'new',
      notes,
      property_id,
    } = req.body;

    if (!client_name) {
      return res.status(400).json({ error: 'client_name is required' });
    }

    const { data, error } = await supabase
      .from('leads')
      .insert([{
        client_name,
        client_phone,
        source,
        status,
        notes,
        property_id: property_id || null,
        assigned_to: req.agent.id,
        agency_id: req.agent.agency_id,
      }])
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ data });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/leads/:id — update lead status or notes
router.patch('/:id', requireAgent, async (req, res, next) => {
  try {
    const { status, notes } = req.body;
    const updates = {};
    if (status !== undefined) updates.status = status;
    if (notes !== undefined) updates.notes = notes;

    const { data, error } = await supabase
      .from('leads')
      .update(updates)
      .eq('id', req.params.id)
      .eq('assigned_to', req.agent.id) // only own leads
      .select()
      .single();

    if (error) throw error;
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
