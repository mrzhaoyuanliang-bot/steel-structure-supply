import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function checkProjects() {
  try {
    const projects = await prisma.project.findMany({
      select: { id: true, title: true, heroImage: true, heroImageThumb: true },
    });
    console.log("Projects with thumbnails:");
    projects.forEach((p) => {
      console.log(`ID: ${p.id}, Title: ${p.title}`);
      console.log(`  Hero: ${p.heroImage}`);
      console.log(`  Thumb: ${p.heroImageThumb}`);
      console.log("");
    });
  } finally {
    await prisma.$disconnect();
  }
}

checkProjects();
