import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';
const origin='https://creatorsbrasilexperience.frillychick32.chatgpt.site';
const good='CBE-AABBCCDDEEFF';
const home=await worker.fetch(new Request(origin+'/'));
assert.equal(home.status,200);
const html=await home.text();
const direct=await worker.fetch(new Request(origin+'/'+good));
assert.equal(direct.status,200);
assert.equal(await direct.text(),html);
const legacy=await worker.fetch(new Request(origin+'/?ref='+good));
assert.equal(legacy.status,200);
assert.equal(await legacy.text(),html);
const specialList=JSON.parse(await readFile(new URL('../worker/special-affiliates.json',import.meta.url),'utf8'));
for(const a of specialList){
 const r=await worker.fetch(new Request(origin+'/'+a.slug));assert.equal(r.status,200);
 assert.equal(await r.text(),html);assert.ok(html.includes(a.slug));
}
const assetFiles=['banner-local-cdl-goiania.webp','creators-brasil-experience.webp','next-one-community.webp','tiktok-footer.webp','vhyra-shop.webp'];
for(const asset of assetFiles){
  const r=await worker.fetch(new Request(origin+'/assets/'+asset+'?v=2'));
  assert.equal(r.status,200);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()),await readFile(new URL('../web/assets/'+asset,import.meta.url)));
}
const missing=await worker.fetch(new Request(origin+'/invalid'));assert.equal(missing.status,404);assert.match(missing.headers.get('content-type'),/text\/html/);assert.match(await missing.text(),/Link de indicação não encontrado/);
assert.equal((await worker.fetch(new Request(origin+'/vip/'+good.toLowerCase()))).status,200);
assert.equal((await worker.fetch(new Request(origin+'/assets/pix-creators-97.png'))).status,404);
assert.match(html,/<section class="pix-section" id="pix" hidden>/);
assert.match(html,/<button type="button" id="affiliate-generate" class="primary-btn" hidden>/);
assert.match(html,/Cadastrar e liberar pagamento/);
assert.ok(html.includes('<input type="hidden" name="indicacao" value="">'));
assert.ok(!html.includes('Quem indicou você ou código de indicação'));
assert.ok(html.includes('if(referral)form.elements.indicacao.value=referral'));
assert.ok(html.includes('referral:form.elements.indicacao.value.trim()'));
assert.ok(html.includes('id="btn-nova-inscricao" class="btn--ghost" hidden'));
assert.ok(html.includes("registrationToken=crypto.randomUUID();registration=null"));
assert.ok(html.includes('id="pix-chave"></code>'));
assert.ok(html.includes('id="pix-email"></strong>'));
assert.doesNotMatch(html,/payment@example\.invalid|TEST_ONLY_NOT_A_PAYMENT|pix-creators-97\.png/);
assert.match(html,/new URL\('\/'\+encodeURIComponent\(slug\),'https:\/\/creatorsexperiencebrasil\.site'\)/);
assert.equal(new URL('/'+good,'https://creatorsexperiencebrasil.site').href,'https://creatorsexperiencebrasil.site/'+good);
console.log('Home, direct referral and legacy query return identical page; five public assets verified; QR and Pix payload are not public.');

assert.equal((await worker.fetch(new Request(origin+'/assets/pix-creators-297.png'))).status,404);
