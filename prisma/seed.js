require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const email = process.env.ADMIN_EMAIL || 'admin@hotellaundry.local';
  const password = process.env.ADMIN_PASSWORD || 'admin12345';

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.user.upsert({
    where: { username },
    update: {},
    create: { name: 'Admin Laundry', username, email, passwordHash, role: 'ADMIN' },
  });

  const count = await prisma.service.count();
  if (count === 0) {
    await prisma.service.createMany({
      data: [
        { name: 'Cuci + Setrika', description: 'Cuci bersih dan setrika rapi', unit: 'KG', price: 12000 },
        { name: 'Cuci Kering', description: 'Cuci dan keringkan tanpa setrika', unit: 'KG', price: 8000 },
        { name: 'Setrika Saja', description: 'Setrika pakaian bersih', unit: 'KG', price: 6000 },
        { name: 'Dry Clean Jas', description: 'Perawatan khusus jas/blazer', unit: 'PIECE', price: 45000 },
        { name: 'Dry Clean Gaun', description: 'Perawatan khusus gaun', unit: 'PIECE', price: 55000 },
        { name: 'Selimut / Bed Cover', description: 'Cuci selimut atau bed cover', unit: 'PIECE', price: 35000 },
      ],
    });
  }
  console.log(`Seed selesai. Admin: ${username} / ${password}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
