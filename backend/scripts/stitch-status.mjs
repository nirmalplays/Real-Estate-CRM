/**
 * Quick check: lists Stitch projects (reads STITCH_API_KEY from env or process.env).
 * Usage from backend folder: npm run stitch:status
 */
import 'dotenv/config';
import { stitch } from '@google/stitch-sdk';

if (!process.env.STITCH_API_KEY) {
  console.error('Set STITCH_API_KEY in backend/.env or export it in the shell.');
  process.exit(1);
}

const projects = await stitch.projects();
console.log('Stitch projects:', projects.length);
for (const p of projects) {
  console.log(' -', p.id ?? p.projectId, p.projectId ?? '');
}
