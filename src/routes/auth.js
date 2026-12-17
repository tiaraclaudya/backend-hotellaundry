const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const prisma = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

const registerSchema = z.object({
  name: z.string().min(2),
  username: z.string().min(3).regex(/^[a-zA-Z0-9_.]+$/, 'Username hanya huruf, angka, _ dan .'),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().optional(),
  roomNumber: z.string().optional(),
});

const loginSchema = z.object({
  identifier: z.string().min(1), // email atau username
  password: z.string().min(1),
});

function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    email: u.email,
    role: u.role,
    phone: u.phone,
    roomNumber: u.roomNumber,
  };
}

router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const username = data.username.toLowerCase();
    const email = data.email.toLowerCase();

    const exists = await prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
    });
    if (exists) {
      return res.status(409).json({ message: 'Username atau email sudah terdaftar' });
    }

    const user = await prisma.user.create({
      data: {
        name: data.name,
        username,
        email,
        passwordHash: await bcrypt.hash(data.password, 10),
        phone: data.phone,
        roomNumber: data.roomNumber,
        role: 'CUSTOMER',
      },
    });
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { identifier, password } = loginSchema.parse(req.body);
    const id = identifier.toLowerCase();

    const user = await prisma.user.findFirst({
      where: { OR: [{ username: id }, { email: id }] },
    });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: 'Email/username atau password salah' });
    }
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ message: 'User tidak ditemukan' });
    res.json({ user: publicUser(user) });
  } catch (e) {
    next(e);
  }
});

const profileSchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().optional().nullable(),
  roomNumber: z.string().optional().nullable(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6, 'Password baru minimal 6 karakter'),
});

router.put('/me', requireAuth, async (req, res, next) => {
  try {
    const data = profileSchema.parse(req.body);
    const clean = (v) => (v === undefined ? undefined : v?.trim() || null);
    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        name: data.name?.trim(),
        phone: clean(data.phone),
        roomNumber: clean(data.roomNumber),
      },
    });
    res.json({ user: publicUser(user) });
  } catch (e) {
    next(e);
  }
});

router.put('/me/password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = passwordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      return res.status(400).json({ message: 'Password saat ini salah' });
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(newPassword, 10) },
    });
    res.json({ message: 'Password berhasil diubah' });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
