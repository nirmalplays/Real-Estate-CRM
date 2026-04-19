require('dotenv').config();
const express = require('express');
const cors = require('cors');

const propertyRoutes = require('./src/routes/property-routes');
const leadRoutes = require('./src/routes/lead-routes');
const matchRoutes = require('./src/routes/match-routes');
const stitchRoutes = require('./src/routes/stitch-routes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(
  cors({
    origin: true,
    credentials: true,
    allowedHeaders: ['Authorization', 'Content-Type'],
  })
);
app.use(express.json({ limit: '2mb' }));

// Main routers
app.use('/api/properties', propertyRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/match', matchRoutes);
app.use('/api/stitch', stitchRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('[Error:', err.message, ']');
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

app.listen(PORT, () => {
  console.log(`Real Estate CRM Backend listening on port ${PORT}`);
});
