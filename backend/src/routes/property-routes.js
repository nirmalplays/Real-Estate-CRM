const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs');
const Groq = require('groq-sdk');
const { extractPropertyData, generatePropertyEmbedding } = require('../prompts/gemini-prompt');
const { requireAgent } = require('../middleware/auth');
const { supabase } = require('../../lib/supabase');

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || 'gsk_mock_api_key_for_local_testing' });
const upload = multer({ dest: 'uploads/' });

const processExtractionResponse = (extractedData) => {
  const confirmed = Object.entries(extractedData)
    .map(([key, value]) => ({ field: key, value }))
    .filter(item => item.value !== null && item.value !== undefined && item.value !== '');

  const warnings = Object.entries(extractedData)
    .map(([key, value]) => ({ field: key, value }))
    .filter(item => item.value === null || item.value === undefined || item.value === '')
    .map(i => ({ ...i, reason: 'not_mentioned' }));

  return { confirmed, warnings };
};

/** Map DB row to shape the mobile app expects (locality, price, …). */
function mapRowToClient(row) {
  const df = row.dynamic_fields || {};
  const locality = row.localities?.[0] ?? df.locality ?? null;
  const price = row.budget != null ? Number(row.budget) : df.price != null ? Number(df.price) : null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    locality,
    price,
    status: df.status ?? 'available',
    property_type: row.property_type ?? df.property_type ?? 'house',
    agency_id: row.agency_id,
    agent_id: row.agent_id,
    created_at: row.created_at,
    ...df,
  };
}

router.get('/', requireAgent, async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from('properties')
      .select('*')
      .eq('agency_id', req.agent.agency_id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json({ data: (data || []).map(mapRowToClient) });
  } catch (error) {
    next(error);
  }
});

router.post('/voice-upload', requireAgent, upload.single('audio'), async (req, res, next) => {
  try {
    const { property_type, transaction_type, language } = req.body;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'Audio file is required' });
    }

    const transcription = await groq.audio.transcriptions.create({
      file: fs.createReadStream(file.path),
      model: 'whisper-large-v3',
    });

    const transcript = transcription.text;
    fs.unlinkSync(file.path);

    const extractedData = await extractPropertyData(
      transcript,
      false,
      property_type,
      transaction_type,
      language || 'en'
    );

    const { confirmed, warnings } = processExtractionResponse(extractedData);

    res.json({
      transcript,
      extracted: extractedData,
      confirmed,
      warnings,
    });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    console.error('Voice Upload Error:', error);
    next(error);
  }
});

router.post('/text-upload', requireAgent, async (req, res, next) => {
  try {
    const { text, property_type, transaction_type, language } = req.body;

    const extractedData = await extractPropertyData(
      text,
      false,
      property_type,
      transaction_type,
      language || 'en'
    );

    const { confirmed, warnings } = processExtractionResponse(extractedData);

    res.json({
      transcript: text,
      extracted: extractedData,
      confirmed,
      warnings,
    });
  } catch (error) {
    console.error('Text Upload Error:', error);
    next(error);
  }
});

router.post('/save', requireAgent, upload.array('photos', 10), async (req, res, next) => {
  try {
    const { property } = req.body;
    const files = req.files;

    if (!property) {
      return res.status(400).json({ error: 'Property data is required' });
    }

    const parsed = JSON.parse(property);
    const {
      title,
      description,
      price,
      locality,
      city,
      pincode,
      facing,
      property_type: ptFromPayload,
      transaction_type,
      voice_transcript,
      ...rest
    } = parsed;

    const propertyType = ptFromPayload || rest.property_type || 'house';

    const dynamic_fields = {
      ...rest,
      locality: locality || rest.locality,
      price: price != null ? price : rest.price,
      city,
      pincode,
      facing,
      transaction_type,
      voice_transcript,
      status: rest.status || 'available',
      property_type: propertyType,
    };

    const embedText = `
      Title: ${title || ''}.
      Description: ${description || ''}.
      Locality: ${locality || ''}.
    `.trim();

    let embedding = null;
    try {
      embedding = await generatePropertyEmbedding(embedText);
    } catch (embedError) {
      console.warn('Embedding generation failed; continuing without vector.', embedError);
    }

    const insertRow = {
      agency_id: req.agent.agency_id,
      agent_id: req.agent.id,
      title: title || 'Untitled listing',
      description: description || '',
      budget: price != null ? Number(price) : null,
      localities: locality ? [locality] : city ? [city] : [],
      bhk: parsed.bhk != null ? String(parsed.bhk) : null,
      property_type: propertyType,
      dynamic_fields,
      updated_at: new Date().toISOString(),
    };

    if (embedding && Array.isArray(embedding) && embedding.length > 0) {
      insertRow.embedding = embedding;
    }

    let { data: inserted, error: insertErr } = await supabase
      .from('properties')
      .insert([insertRow])
      .select()
      .single();

    if (insertErr && insertRow.embedding) {
      console.warn('Insert with embedding failed; retrying without vector.', insertErr.message);
      delete insertRow.embedding;
      ({ data: inserted, error: insertErr } = await supabase
        .from('properties')
        .insert([insertRow])
        .select()
        .single());
    }

    if (insertErr) {
      console.error('Supabase insert error:', insertErr);
      if (files?.length) {
        for (const f of files) {
          if (fs.existsSync(f.path)) fs.unlinkSync(f.path);
        }
      }
      return res.status(400).json({ error: insertErr.message || 'Failed to save property' });
    }

    if (files?.length) {
      for (const f of files) {
        if (fs.existsSync(f.path)) fs.unlinkSync(f.path);
      }
    }

    res.json({
      message: 'Property successfully processed',
      property: mapRowToClient(inserted),
      photosSaved: files ? files.length : 0,
    });
  } catch (error) {
    if (req.files?.length) {
      for (const f of req.files) {
        if (fs.existsSync(f.path)) fs.unlinkSync(f.path);
      }
    }
    console.error('Save Property Error:', error);
    next(error);
  }
});

module.exports = router;
