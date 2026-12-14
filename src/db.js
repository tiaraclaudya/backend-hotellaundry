const { PrismaClient } = require('@prisma/client');

// Satu instance per proses; di dev (--watch) dipakai ulang lewat globalThis
// supaya koneksi tidak menumpuk. Di Vercel tiap instance function punya satu.
const prisma = globalThis.__prisma || new PrismaClient();
if (process.env.NODE_ENV !== 'production') globalThis.__prisma = prisma;

module.exports = prisma;
