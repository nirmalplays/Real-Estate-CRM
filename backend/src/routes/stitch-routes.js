/**
 * Google Stitch (@google/stitch-sdk) — server-side only.
 * Set STITCH_ENABLE=true and STITCH_API_KEY in .env (never commit the key).
 */
const express = require('express');

const router = express.Router();

function stitchEnabled(req, res, next) {
  if (process.env.STITCH_ENABLE !== 'true') {
    return res.status(503).json({
      error: 'Stitch API is disabled. Set STITCH_ENABLE=true in backend/.env',
    });
  }
  if (!process.env.STITCH_API_KEY) {
    return res.status(503).json({ error: 'STITCH_API_KEY is not set in backend/.env' });
  }
  next();
}

router.use(stitchEnabled);

router.get('/status', async (req, res, next) => {
  try {
    const { stitch } = await import('@google/stitch-sdk');
    const projects = await stitch.projects();
    res.json({
      ok: true,
      connected: true,
      projectCount: Array.isArray(projects) ? projects.length : 0,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/projects', async (req, res, next) => {
  try {
    const { stitch } = await import('@google/stitch-sdk');
    const projects = await stitch.projects();
    const list = (Array.isArray(projects) ? projects : []).map((p) => ({
      id: p.id,
      projectId: p.projectId,
    }));
    res.json({ projects: list });
  } catch (err) {
    next(err);
  }
});

/** Generate a new screen from a text prompt (uses Stitch quota). */
router.post('/project/:projectId/generate', async (req, res, next) => {
  try {
    const { prompt, deviceType } = req.body || {};
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'prompt (string) is required' });
    }
    const dt = deviceType || 'MOBILE';
    const { stitch } = await import('@google/stitch-sdk');
    const project = stitch.project(String(req.params.projectId));
    const screen = await project.generate(prompt, dt);
    const htmlUrl = await screen.getHtml();
    const imageUrl = await screen.getImage();
    res.json({
      screenId: screen.screenId || screen.id,
      htmlUrl,
      imageUrl,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
