import {readFileSync as read, readdirSync, existsSync} from "node:fs";
import assert from "node:assert/strict";
const html=read('dist/index.html','utf8');
assert(html.includes('noindex') && html.includes('Content-Security-Policy'));
for(const [,file] of html.matchAll(/(?:src|href)="\/site\/([^"]+)"/g)) assert(existsSync('dist/'+file),file);
for(const file of readdirSync('dist',{recursive:true})) {
  assert(!file.endsWith('.php') && !file.split('/').some(s=>s.startsWith('.')));
  if(/\.(css|js|html)$/.test(file)) assert.doesNotMatch(read('dist/'+file,'utf8'),/genesiofc|class="social"|soundcloud\.com|\.dev\.vars|GITHUB_TOKEN|wp-config/);
}
const data=JSON.parse(read('src/catalog.json'));
assert(data.releases.length>0 && data.shows.length>0);
assert(!data.releases.some(t=>/\bextended\b/i.test(t.title)));
console.log(data.releases.length, 'releases,',data.shows.length,'shows. No social links.');
for (const name of readdirSync('dist/build').filter(n=>n.endsWith('.js'))) {
  assert.doesNotMatch(read('dist/build/'+name,'utf8'),/genesi-studio\.shinycrust32\.chatgpt\.site/);
}
assert.doesNotMatch(html,/genesi-studio\.shinycrust32\.chatgpt\.site/);
