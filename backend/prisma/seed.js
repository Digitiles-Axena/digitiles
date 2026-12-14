const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const roles = [
  { name: 'CUSTOMER', description: 'Buys tiles and requests quotations' },
  { name: 'PARTNER', description: 'Dealer or showroom that lists products and sends quotations' },
  { name: 'PROFESSIONAL', description: 'Engineer, contractor or tile installer' },
  { name: 'LOGISTICS', description: 'Delivery and transport provider' },
  { name: 'ADMIN', description: 'Legacy main administrator (treated as MAIN_ADMIN; reassign and remove)' },
  { name: 'MAIN_ADMIN', description: 'Platform owner: full ecosystem overview/control, grants sub-admin permissions' },
  { name: 'SUB_ADMIN', description: 'Sub-administrator: only permissions explicitly granted by the main admin' },
];

const categories = [
  { name: 'Floor Tiles', description: 'Tiles for floors, indoor and outdoor' },
  { name: 'Wall Tiles', description: 'Tiles for walls, kitchens and bathrooms' },
  { name: 'Sanitary Ware', description: 'Basins, toilets, faucets and bathroom fittings' },
  { name: 'Adhesive & Grout', description: 'Tile adhesives, grouts and related materials' },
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

  for (const category of categories) {
    await prisma.category.upsert({
      where: { name: category.name },
      update: { description: category.description },
      create: category,
    });
  }
  console.log('Categories seeded');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());