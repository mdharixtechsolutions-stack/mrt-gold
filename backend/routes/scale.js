import { Router } from 'express';
import { getStore } from '../db.js';

const router = Router();

// In-memory scale state for local bridge / simulation fallback
let activeScaleState = {
  weight: 0.000,
  unit: 'g',
  is_stable: true,
  scale_model: 'MRT Gold Digital Precision Scale 0.001g',
  tare_weight: 0.000,
  connection_status: 'online',
  last_updated: new Date().toISOString()
};

// GET /api/scale/live — Fetch current live or simulated scale reading
router.get('/live', (req, res) => {
  try {
    const store = getStore();
    const scaleSettings = store.settings?.weighing_scale || {};

    const netReading = Math.max(0, Number((activeScaleState.weight - (scaleSettings.tare_deduction_grams || 0)).toFixed(3)));

    res.json({
      status: 'ok',
      weight: netReading,
      gross_raw_weight: Number(activeScaleState.weight.toFixed(3)),
      unit: activeScaleState.unit,
      is_stable: activeScaleState.is_stable,
      scale_model: scaleSettings.model_name || activeScaleState.scale_model,
      connection_type: scaleSettings.connection_type || 'web_serial',
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('[MRT Gold Scale] Live reading error:', err);
    res.status(500).json({ error: 'Failed to read scale data.' });
  }
});

// POST /api/scale/simulate — Set simulated scale reading (for testing/demo)
router.post('/simulate', (req, res) => {
  try {
    const { weight, is_stable = true, scale_model } = req.body || {};
    const parsedWeight = Math.max(0, Number(weight) || 0);

    activeScaleState.weight = parsedWeight;
    activeScaleState.is_stable = Boolean(is_stable);
    if (scale_model) activeScaleState.scale_model = String(scale_model);
    activeScaleState.last_updated = new Date().toISOString();

    res.json({
      message: `Scale weight set to ${parsedWeight.toFixed(3)}g`,
      reading: {
        weight: parsedWeight,
        unit: 'g',
        is_stable: activeScaleState.is_stable,
        scale_model: activeScaleState.scale_model,
        timestamp: activeScaleState.last_updated
      }
    });
  } catch (err) {
    console.error('[MRT Gold Scale] Simulate error:', err);
    res.status(500).json({ error: 'Failed to simulate scale reading.' });
  }
});

// POST /api/scale/tare — Zero / tare the scale
router.post('/tare', (req, res) => {
  try {
    activeScaleState.tare_weight = activeScaleState.weight;
    activeScaleState.weight = 0.000;
    activeScaleState.is_stable = true;
    activeScaleState.last_updated = new Date().toISOString();

    res.json({
      message: 'Scale tared to 0.000g successfully.',
      reading: {
        weight: 0.000,
        unit: 'g',
        is_stable: true,
        timestamp: activeScaleState.last_updated
      }
    });
  } catch (err) {
    console.error('[MRT Gold Scale] Tare error:', err);
    res.status(500).json({ error: 'Failed to tare scale.' });
  }
});

export default router;
