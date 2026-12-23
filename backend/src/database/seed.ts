import { readdirSync } from 'fs';
import { join } from 'path';
import { DataSource } from 'typeorm';
import AppDataSource from './data-source';

type SeedFn = (dataSource: DataSource) => Promise<void>;

async function runSeeds(): Promise<void> {
  const seedsDir = join(__dirname, 'seeds');
  const files = readdirSync(seedsDir)
    .filter((f) => /\.(ts|js)$/.test(f) && !f.endsWith('.d.ts'))
    .sort();

  await AppDataSource.initialize();
  try {
    for (const file of files) {
      const { default: seed } = (await import(join(seedsDir, file))) as {
        default: SeedFn;
      };
      await seed(AppDataSource);
      console.log(`Seed executed: ${file}`);
    }
    if (files.length === 0) {
      console.log('No seed files found.');
    }
  } finally {
    await AppDataSource.destroy();
  }
}

runSeeds().catch((err) => {
  console.error(err);
  process.exit(1);
});
