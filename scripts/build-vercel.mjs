import {readFile,writeFile,rm,mkdir,copyFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const src=resolve(root,'sites-app/web');
const out=resolve(root,'public');
const slugs=JSON.parse(await readFile(resolve(root,'sites-app/worker/special-affiliates.json'),'utf8')).map(a=>a.slug);
const page=(await readFile(resolve(src,'index.html'),'utf8')).replace('/*special-referrals*/[]',JSON.stringify(slugs));
assert.match(page,/<section class="pix-section" id="pix" hidden>/);
assert.match(page,/<div class="affiliate__result" id="affiliate-result" hidden>/);
assert.match(page,/id="affiliate-generate" class="primary-btn" hidden/);
assert.match(page,/id="pix-chave"><\/code>/);
assert.match(page,/id="pix-email"><\/strong>/);
assert.doesNotMatch(page,/0002012648|pix-creators-(?:97|297)\.png|nutratechdigital@gmail\.com/i);
assert.match(page,/Cadastrar e liberar pagamento/);
assert.ok(page.includes('<input type="hidden" name="indicacao" value="">'));
assert.ok(!page.includes('Quem indicou você ou código de indicação'));
assert.equal(await readFile(resolve(root,'index.html'),'utf8').then(x=>x.replace(/"\s*,\s*"/g,'","')),page.replace(/"\s*,\s*"/g,'","'),'Root HTML must match current public page');
const paths=['banner-local-cdl-goiania.webp','creators-brasil-experience.webp','next-one-community.webp','tiktok-footer.webp','vhyra-shop.webp'];
await rm(out,{recursive:true,force:true});await mkdir(resolve(out,'assets'),{recursive:true});
await writeFile(resolve(out,'index.html'),page);
for(const asset of paths)await copyFile(resolve(src,'assets',asset),resolve(out,'assets',asset));
const config=JSON.parse(await readFile(resolve(root,'vercel.json'),'utf8'));
for(const p of ['/','/index.html','/api/registrations','/api/checkout','/api/tickets','/api/affiliate/code','/api/affiliate/recover',...slugs.map(s=>'/'+s)]){
 assert.ok(config.rewrites.some(r=>r.source===p&&r.destination.endsWith(p)), 'Missing route: '+p);
}
assert.ok(!config.rewrites.some(r=>r.source.startsWith('/api/admin')));
assert.ok(config.rewrites.some(r=>r.source.startsWith('/:slug(')&&r.destination.endsWith('/vip/:slug')),'Missing dynamic VIP referral route');
assert.equal(config.outputDirectory,'public');
console.log('Vercel: current registration page and five public assets; no payment data or admin source in public output.');
