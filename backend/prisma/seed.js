const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const roles = [
  { name: 'CUSTOMER', description: 'Buys tiles and requests quotations' },
  { name: 'PARTNER', description: 'Dealer or showroom that lists products and sends quotations' },
  { name: 'PROFESSIONAL', description: 'Engineer, contractor or tile installer' },
  { name: 'LOGISTICS', description: 'Delivery and transport provider' },
  { name: 'ADMIN', description: 'Platform administrator' },
];

async function main() {
  for (const role of roles) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: role,
    });
  }
  console.log('Roles seeded');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());