/**
 * CARGA SEGURA — Backend
 * ---------------------------------------------------------
 * API de trazabilidad de envíos + pasarela de pago simulada
 * (tarjeta, QR y billetera digital), inspirada en flujos reales
 * de integración con pasarelas colombianas (ADDI, Mercado Pago,
 * OTP/TOTP para verificación adicional).
 *
 * Almacenamiento en memoria — a propósito, para que el proyecto
 * sea fácil de correr sin instalar una base de datos. El README
 * explica cómo migrarlo a una base de datos real.
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());

// ---------------------------------------------------------
// Datos de referencia: corredor de carga y etapas de envío
// ---------------------------------------------------------
const CITIES = {
  bogota:       { name: 'Bogotá',       x: 30, y: 80 },
  tunja:        { name: 'Tunja',        x: 40, y: 62 },
  bucaramanga:  { name: 'Bucaramanga',  x: 48, y: 42 },
  barranquilla: { name: 'Barranquilla', x: 60, y: 14 },
  cartagena:    { name: 'Cartagena',    x: 42, y: 8  }
};

const STAGES = [
  { key: 'creado',              label: 'Envío creado',        percent: 0   },
  { key: 'recogido',            label: 'Recogido en origen',  percent: 15  },
  { key: 'en_transito',         label: 'En tránsito',         percent: 50  },
  { key: 'en_bodega_regional',  label: 'En bodega regional',  percent: 75  },
  { key: 'en_reparto',          label: 'En reparto',          percent: 90  },
  { key: 'entregado',           label: 'Entregado',           percent: 100 }
];

const shipments = new Map();
const payments = new Map();

function genTrackingCode(){
  return 'CS-' + Math.random().toString(36).slice(2, 8).toUpperCase();
}
function genPaymentId(){
  return 'PAY-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
}

function createShipment({ origin, destination, weightKg, declaredValue, sender, receiver }){
  const code = genTrackingCode();
  const now = Date.now();
  const shipment = {
    trackingCode: code,
    origin, destination, weightKg, declaredValue, sender, receiver,
    stageIndex: 0,
    history: [{ stage: 'creado', at: now }],
    paid: false
  };
  shipments.set(code, shipment);
  return shipment;
}

function publicShipment(s){
  return {
    trackingCode: s.trackingCode,
    origin: s.origin, originName: CITIES[s.origin]?.name,
    destination: s.destination, destinationName: CITIES[s.destination]?.name,
    weightKg: s.weightKg, declaredValue: s.declaredValue,
    sender: s.sender, receiver: s.receiver,
    stage: STAGES[s.stageIndex],
    history: s.history.map(h => ({ ...h, label: STAGES.find(st => st.key === h.stage)?.label })),
    paid: s.paid
  };
}

// ---------------------------------------------------------
// Datos de demostración (para que el tracking funcione desde ya)
// ---------------------------------------------------------
(function seed(){
  const s1 = createShipment({
    origin: 'bogota', destination: 'cartagena', weightKg: 850, declaredValue: 12000000,
    sender: 'Textiles del Centro SAS', receiver: 'Comercializadora Caribe Ltda'
  });
  s1.stageIndex = 2;
  s1.paid = true;
  s1.history = [
    { stage: 'creado',      at: Date.now() - 1000*60*60*30 },
    { stage: 'recogido',    at: Date.now() - 1000*60*60*24 },
    { stage: 'en_transito', at: Date.now() - 1000*60*60*6  }
  ];

  const s2 = createShipment({
    origin: 'bogota', destination: 'bucaramanga', weightKg: 220, declaredValue: 3500000,
    sender: 'Ferretería Andina', receiver: 'Distribuciones Santander'
  });
  s2.stageIndex = 5;
  s2.paid = true;
  s2.history = STAGES.map((st, i) => ({ stage: st.key, at: Date.now() - (STAGES.length - i) * 1000*60*60*8 }));

  console.log('[CARGA SEGURA] Envíos de demostración cargados:', s1.trackingCode, s2.trackingCode);
})();

// ---------------------------------------------------------
// Endpoints
// ---------------------------------------------------------
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', protocol: 'CARGA SEGURA v1', shipments: shipments.size, payments: payments.size });
});

app.get('/api/route-map', (req, res) => {
  res.json({ cities: CITIES, stages: STAGES });
});

app.post('/api/shipments', (req, res) => {
  const { origin, destination, weightKg, declaredValue, sender, receiver } = req.body || {};
  if(!origin || !destination || !weightKg || !sender || !receiver){
    return res.status(400).json({ error: 'Faltan campos obligatorios: origin, destination, weightKg, sender, receiver.' });
  }
  if(!CITIES[origin] || !CITIES[destination]){
    return res.status(400).json({ error: 'Ciudad de origen o destino no soportada en este corredor.' });
  }
  if(origin === destination){
    return res.status(400).json({ error: 'El origen y el destino no pueden ser la misma ciudad.' });
  }

  const shipment = createShipment({
    origin, destination,
    weightKg: Number(weightKg),
    declaredValue: Number(declaredValue) || 0,
    sender, receiver
  });

  const flete = Math.round(shipment.weightKg * 3500);
  const seguro = Math.round(shipment.declaredValue * 0.005);

  res.status(201).json({ shipment: publicShipment(shipment), pricing: { flete, seguro, total: flete + seguro } });
});

app.get('/api/shipments/:code', (req, res) => {
  const s = shipments.get(req.params.code.toUpperCase());
  if(!s) return res.status(404).json({ error: 'No existe un envío con ese código de rastreo.' });
  res.json({ shipment: publicShipment(s) });
});

app.post('/api/shipments/:code/advance', (req, res) => {
  const s = shipments.get(req.params.code.toUpperCase());
  if(!s) return res.status(404).json({ error: 'No existe un envío con ese código de rastreo.' });
  if(!s.paid) return res.status(402).json({ error: 'Este envío tiene un pago pendiente. Complétalo antes de avanzar el estado.' });
  if(s.stageIndex >= STAGES.length - 1) return res.status(409).json({ error: 'Este envío ya fue entregado.' });

  s.stageIndex += 1;
  s.history.push({ stage: STAGES[s.stageIndex].key, at: Date.now() });
  res.json({ shipment: publicShipment(s) });
});

// --- Pasarela de pago simulada ---
app.post('/api/payments/checkout', (req, res) => {
  const { trackingCode, method, amount } = req.body || {};
  const s = shipments.get((trackingCode || '').toUpperCase());
  if(!s) return res.status(404).json({ error: 'Envío no encontrado.' });
  if(!['card', 'qr', 'wallet'].includes(method)) return res.status(400).json({ error: 'Método de pago no soportado.' });

  const paymentId = genPaymentId();
  let status, reason = null;

  if(method === 'qr'){
    // Los pagos QR quedan pendientes hasta que el usuario confirma en su app de billetera
    status = 'pendiente';
  } else {
    const roll = Math.random();
    if(roll < 0.85) status = 'aprobado';
    else if(roll < 0.94){ status = 'rechazado'; reason = 'Fondos insuficientes'; }
    else { status = 'requiere_otp'; reason = 'Verificación adicional requerida'; }
  }

  const payment = { paymentId, trackingCode: s.trackingCode, method, amount, status, reason, createdAt: Date.now() };
  payments.set(paymentId, payment);
  if(status === 'aprobado') s.paid = true;

  res.json({ payment });
});

app.post('/api/payments/:id/confirm-otp', (req, res) => {
  const p = payments.get(req.params.id);
  if(!p) return res.status(404).json({ error: 'Pago no encontrado.' });
  const { code } = req.body || {};
  if(code !== '000000'){
    return res.status(400).json({ error: 'Código OTP incorrecto. (En este simulador siempre es 000000.)' });
  }
  p.status = 'aprobado';
  const s = shipments.get(p.trackingCode);
  if(s) s.paid = true;
  res.json({ payment: p });
});

app.post('/api/payments/:id/confirm-qr', (req, res) => {
  const p = payments.get(req.params.id);
  if(!p) return res.status(404).json({ error: 'Pago no encontrado.' });
  p.status = 'aprobado';
  const s = shipments.get(p.trackingCode);
  if(s) s.paid = true;
  res.json({ payment: p });
});

app.get('/api/payments/:id', (req, res) => {
  const p = payments.get(req.params.id);
  if(!p) return res.status(404).json({ error: 'Pago no encontrado.' });
  res.json({ payment: p });
});

app.listen(PORT, () => {
  console.log(`CARGA SEGURA backend escuchando en http://localhost:${PORT}`);
});
