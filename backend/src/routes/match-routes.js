const express = require('express');
const router = express.Router();
const { requireAgent } = require('../middleware/auth');
const { supabase } = require('../../lib/supabase');

function rowToMatchResult(row, score) {
  const df = row.dynamic_fields || {};
  const locality = row.localities?.[0] ?? df.locality ?? '';
  const price = row.budget != null ? Number(row.budget) : df.price != null ? Number(df.price) : 0;
  const bhkNum = row.bhk != null ? parseInt(String(row.bhk), 10) : df.bhk;
  const area =
    df.built_up_area_sqft ||
    df.carpet_area_sqft ||
    df.area_sqft ||
    null;

  return {
    id: row.id,
    title: row.title,
    locality,
    location: df.city || locality,
    price,
    bhk: Number.isFinite(bhkNum) ? bhkNum : null,
    area: area != null ? String(area) : null,
    score,
    property_type: row.property_type,
  };
}

router.post('/search', requireAgent, async (req, res, next) => {
  try {
    const {
      property_type,
      bhk,
      budget_min,
      budget_max,
      localities,
    } = req.body;

    const { data: rows, error } = await supabase
      .from('properties')
      .select('*')
      .eq('agency_id', req.agent.agency_id)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw error;

    let list = rows || [];

    if (property_type) {
      const pt = String(property_type).toLowerCase();
      list = list.filter(r => String(r.property_type || '').toLowerCase() === pt);
    }

    if (bhk != null && bhk !== '') {
      const bs = String(bhk);
      list = list.filter(r => {
        const rb = r.bhk != null ? String(r.bhk) : '';
        const db = r.dynamic_fields?.bhk;
        return rb === bs || String(db) === bs;
      });
    }

    if (localities && Array.isArray(localities) && localities.length > 0) {
      const needle = String(localities[0]).toLowerCase();
      list = list.filter(r => {
        const locs = (r.localities || []).join(' ').toLowerCase();
        const dloc = String(r.dynamic_fields?.locality || '').toLowerCase();
        return locs.includes(needle) || dloc.includes(needle);
      });
    }

    if (budget_min != null) {
      const min = Number(budget_min);
      list = list.filter(r => {
        const p = r.budget != null ? Number(r.budget) : r.dynamic_fields?.price;
        return p == null || Number(p) >= min;
      });
    }
    if (budget_max != null) {
      const max = Number(budget_max);
      list = list.filter(r => {
        const p = r.budget != null ? Number(r.budget) : r.dynamic_fields?.price;
        return p == null || Number(p) <= max;
      });
    }

    const results = list.map((row, i) => {
      const base = 0.72;
      const bump = Math.min(0.23, (list.length - i) * 0.01);
      const score = Math.min(0.98, base + bump);
      return rowToMatchResult(row, score);
    });

    res.json({ results, matches: results });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
