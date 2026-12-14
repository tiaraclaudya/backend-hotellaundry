const express = require('express');
const { z } = require('zod');
const prisma = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const STATUSES = ['PENDING', 'ACCEPTED', 'REJECTED', 'PROCESSING', 'DONE'];

// Alur status yang diizinkan
const TRANSITIONS = {
  PENDING: ['ACCEPTED', 'REJECTED'],
  ACCEPTED: ['PROCESSING'],
  PROCESSING: ['DONE'],
  REJECTED: [],
  DONE: [],
};

const createSchema = z.object({
  clientId: z.string().min(8).optional(), // UUID dari app untuk sinkronisasi offline
  roomNumber: z.string().optional().nullable(),
  pickupTime: z.string().datetime({ offset: true }).optional().nullable(),
  specialInstructions: z.string().optional().nullable(),
  items: z
    .array(
      z.object({
        serviceId: z.string().min(1),
        quantity: z.number().positive(),
      }),
    )
    .min(1, 'Minimal satu item layanan'),
});

const statusSchema = z.object({
  status: z.enum(['ACCEPTED', 'REJECTED', 'PROCESSING', 'DONE']),
  reason: z.string().optional(),
});

const include = {
  items: true,
  user: { select: { id: true, name: true, username: true, phone: true } },
};

// Pelanggan: pesanan miliknya. Admin: semua pesanan.
// Query opsional: ?status=PENDING,ACCEPTED
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const where = {};
    if (req.user.role !== 'ADMIN') where.userId = req.user.id;

    if (req.query.status) {
      const list = String(req.query.status)
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => STATUSES.includes(s));
      if (list.length) where.status = { in: list };
    }

    const orders = await prisma.order.findMany({
      where,
      include,
      orderBy: { createdAt: 'desc' },
    });
    res.json({ orders });
  } catch (e) {
    next(e);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({ where: { id: req.params.id }, include });
    if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
    if (req.user.role !== 'ADMIN' && order.userId !== req.user.id) {
      return res.status(403).json({ message: 'Bukan pesanan Anda' });
    }
    res.json({ order });
  } catch (e) {
    next(e);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role !== 'CUSTOMER') {
      return res.status(403).json({ message: 'Hanya pelanggan yang dapat membuat pesanan' });
    }
    const data = createSchema.parse(req.body);

    // Idempotent: jika clientId sudah pernah dikirim, kembalikan order yang ada.
    if (data.clientId) {
      const existing = await prisma.order.findUnique({
        where: { clientId: data.clientId },
        include,
      });
      if (existing) return res.status(200).json({ order: existing });
    }

    const serviceIds = [...new Set(data.items.map((i) => i.serviceId))];
    const services = await prisma.service.findMany({
      where: { id: { in: serviceIds }, active: true },
    });
    if (services.length !== serviceIds.length) {
      return res.status(400).json({ message: 'Ada layanan yang tidak valid atau nonaktif' });
    }
    const byId = new Map(services.map((s) => [s.id, s]));

    const items = data.items.map((i) => {
      const s = byId.get(i.serviceId);
      return {
        serviceId: s.id,
        serviceName: s.name,
        unit: s.unit,
        unitPrice: s.price,
        quantity: i.quantity,
        subtotal: Math.round(s.price * i.quantity),
      };
    });
    const totalPrice = items.reduce((sum, i) => sum + i.subtotal, 0);

    const order = await prisma.order.create({
      data: {
        clientId: data.clientId,
        userId: req.user.id,
        roomNumber: data.roomNumber,
        pickupTime: data.pickupTime ? new Date(data.pickupTime) : null,
        specialInstructions: data.specialInstructions,
        totalPrice,
        items: { create: items },
      },
      include,
    });
    res.status(201).json({ order });
  } catch (e) {
    next(e);
  }
});

router.put('/:id/status', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { status, reason } = statusSchema.parse(req.body);

    const order = await prisma.order.findUnique({ where: { id: req.params.id } });
    if (!order) return res.status(404).json({ message: 'Pesanan tidak ditemukan' });

    if (!TRANSITIONS[order.status].includes(status)) {
      return res.status(409).json({
        message: `Status tidak bisa diubah dari ${order.status} ke ${status}`,
      });
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status,
        rejectReason: status === 'REJECTED' ? reason || null : null,
      },
      include,
    });
    res.json({ order: updated });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
