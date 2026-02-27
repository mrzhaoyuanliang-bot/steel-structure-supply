/* eslint-disable @typescript-eslint/no-require-imports */
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function checkLatestProducts() {
  try {
    const latest = await prisma.product.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        main_image: true,
        main_image_thumb: true,
        gallery: true,
        createdAt: true,
      },
    });

    console.log("最新5个产品:");
    latest.forEach((p) => {
      console.log(`ID: ${p.id}, 名称: ${p.name}`);
      console.log(`主图: ${p.main_image}`);
      console.log(`缩略图: ${p.main_image_thumb}`);
      console.log(`附图数量: ${p.gallery ? JSON.parse(p.gallery).length : 0}`);
      console.log(`创建时间: ${p.createdAt}`);
      console.log("---");
    });
  } catch (error) {
    console.error("查询失败:", error);
  } finally {
    await prisma.$disconnect();
  }
}

checkLatestProducts();
