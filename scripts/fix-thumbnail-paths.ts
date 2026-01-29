import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function fixThumbnailPaths() {
  try {
    // 获取所有包含 /public 前缀的项目并逐一更新
    const projects = await prisma.project.findMany({
      where: {
        heroImageThumb: {
          startsWith: "/public/",
        },
      },
      select: { id: true, heroImageThumb: true },
    });

    console.log(`Found ${projects.length} projects to update`);

    for (const project of projects) {
      const newThumbPath = project.heroImageThumb?.replace("/public", "");
      await prisma.project.update({
        where: { id: project.id },
        data: { heroImageThumb: newThumbPath },
      });
      console.log(`Updated project ${project.id}: ${project.heroImageThumb} -> ${newThumbPath}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

fixThumbnailPaths();
