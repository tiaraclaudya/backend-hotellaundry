const express = require('express');
const { z } = require('zod');
const prisma = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const serviceSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional().nullable(),
  unit: z.enum(['KG', 'PIECE']),
  price: z.number().int().nonnegative(),
  active: z.boolean().optional(),
});

// Semua user login bisa melihat katalog; pelanggan hanya layanan aktif.
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const where = req.user.role === 'ADMIN' ? {} : { active: true };
    const services = await prisma.service.findMany({ where, orderBy: { createdAt: 'asc' } });
    res.json({ services });
  } catch (e) {
    next(e);
  }
});

router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const data = serviceSchema.parse(req.body);
    const service = await prisma.service.create({ data });
    res.status(201).json({ service });
  } catch (e) {
    next(e);
  }
});

router.put('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const data = serviceSchema.partial().parse(req.body);
    const service = await prisma.service.update({ where: { id: req.params.id }, data });
    res.json({ service });
  } catch (e) {
    next(e);
  }
});

// Soft delete: nonaktifkan agar riwayat order tetap utuh.
router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const service = await prisma.service.update({
      where: { id: req.params.id },
      data: { active: false },
    });
    res.json({ service });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
