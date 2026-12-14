require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { ZodError } = require('zod');

const authRoutes = require('./routes/auth');
const serviceRoutes = require('./routes/services');
const orderRoutes = require('./routes/orders');

// App Express murni (tanpa listen) agar bisa dipakai lokal maupun di Vercel.
const app = express();
app.use(cors());
app.use(express.json());

app.get('/', (_req, res) => res.json({ name: 'Hotel Laundry Care API', ok: true }));
app.get('/health', (_req, res) => res.json({ ok: true }));

// Gagal dengan pesan jelas jika env wajib belum diisi (di serverless
// process.exit tidak boleh dipakai).
app.use((_req, res, next) => {
  const missing = ['JWT_SECRET', 'DATABASE_URL'].filter((k) => !process.env[k]);
  if (missing.length) {
    return res
      .status(500)
      .json({ message: `Environment variable belum diset: ${missing.join(', ')}` });
  }
  next();
});

app.use('/auth', authRoutes);
app.use('/services', serviceRoutes);
app.use('/orders', orderRoutes);

app.use((_req, res) => res.status(404).json({ message: 'Endpoint tidak ditemukan' }));

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({
      message: err.issues[0]?.message || 'Data tidak valid',
      errors: err.issues,
    });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({ message: 'Data tidak ditemukan' });
  }
  console.error(err);
  res.status(500).json({ message: 'Terjadi kesalahan pada server' });
});

module.exports = app;
