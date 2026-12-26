import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const root=process.cwd(), checks=[], failures=[];
const read=(p)=>readFile(resolve(root,p),'utf8');
const check=(name,ok,detail='')=>{checks.push({name,ok:Boolean(ok),detail});if(!ok)failures.push(name);};
const [schema,migration,worker,processor,api,controller,appModule,registry,compose,pkg,envExample,enqueue]=await Promise.all([
  read('apps/api/prisma/schema.prisma'),read('apps/api/prisma/migrations/20261210170000_core_audio_domain/migration.sql'),
  read('apps/worker/src/main.ts'),read('apps/worker/src/rss/feed-processor.ts'),read('apps/api/src/catalog/catalog.service.ts'),
  read('apps/api/src/catalog/catalog.controller.ts'),read('apps/api/src/modules/app.module.ts'),read('apps/worker/src/data/rss-sources.json'),read('docker-compose.yml'),
  read('package.json'),read('.env.example'),read('apps/worker/src/rss/enqueue.ts')
]);
const feeds=JSON.parse(registry);
check('Podcast/episode/feed/category/tag domain models', ['model Podcast {','model Episode {','model PodcastFeed {','model Category {','model Tag {','model FeedSyncRun {'].every(x=>schema.includes(x)));
check('Phase 3 PostgreSQL migration includes all core tables', ['CREATE TABLE "podcasts"','CREATE TABLE "episodes"','CREATE TABLE "podcast_feeds"','CREATE TABLE "categories"','CREATE TABLE "tags"','CREATE TABLE "feed_sync_runs"'].every(x=>migration.includes(x)));
check('RSS registry contains 16 normalized unique feeds',feeds.length===16 && new Set(feeds.map(x=>x.canonicalUrl)).size===16,`${feeds.length} feeds`);
check('RSS worker has initial and six-hour recurring ingestion',worker.includes("queue.add('sync-feed'") && worker.includes('every:6*60*60*1000'));
check('RSS processor supports RSS/Atom and conditional HTTP fetch',processor.includes('XMLParser') && processor.includes('if-none-match') && processor.includes('if-modified-since'));
check('Episode import is idempotent by podcast and source GUID',processor.includes('ON CONFLICT ("podcastId","guid") DO UPDATE'));
check('Feed sync history and failed-source retention exist',processor.includes('feed_sync_runs') && processor.includes("VALUES ($1,$2,'FAILED'"));
check('Public catalog and creator endpoints exist',api.includes('listPodcasts') && api.includes('createForOrganization') && appModule.includes('CatalogModule') && controller.includes("@Get('podcasts/:slug')") && controller.includes("@Post(':podcastId/episodes')"));
check('Audio source URLs retained without file rehosting',processor.includes('audioUrl') && !processor.includes('S3') && !processor.includes('putObject'));
check('User supplied Docker Compose changes applied',compose.includes('postgres:17-alpine') && compose.includes('bitnamilegacy/minio:latest') && compose.includes('MINIO_DEFAULT_BUCKETS: audio-local'));
check('Worker loads root environment and has unit tests',worker.includes("dotenv.config") && (await read('apps/worker/src/rss/feed-processor.spec.ts')).includes('parseDuration'));
check('Host-run worker and enqueue command match Docker Redis host port',envExample.includes('REDIS_URL=redis://localhost:6390') && worker.includes("redis://localhost:6390") && enqueue.includes("redis://localhost:6390") && compose.includes('6390:6379'));
check('RSS enqueue command registered',JSON.parse(pkg).scripts['rss:enqueue']!==undefined);
for(const item of checks)process.stdout.write(`${item.ok?'PASS':'FAIL'} ${item.name}${item.detail?` — ${item.detail}`:''}\n`);
process.stdout.write(`\n${checks.length-failures.length}/${checks.length} Phase 3 static checks passed.\n`);
if(failures.length)process.exitCode=1;
