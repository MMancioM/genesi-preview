import assert from 'node:assert/strict';
import {startPrivacy} from '../src/privacy.js';
const jar=new Map(), elements=new Map(), listeners=new Map();
globalThis.window={genesiLanguage:{t:it=>it},addEventListener:(k,fn)=>listeners.set(k,fn),dispatchEvent:()=>{}};
globalThis.location={protocol:'https:'};
globalThis.BroadcastChannel=undefined;
globalThis.setInterval=()=>{};
globalThis.document={
  get cookie(){return [...jar].map(([k,v])=>k+'='+v).join('; ');},
  set cookie(raw){
    const [key,value]=raw.split(';')[0].split('=');
    assert.match(raw,/Path=\/; SameSite=Lax; Secure/);
    if(raw.includes('Max-Age=0;'))jar.delete(key);
    else jar.set(key,value);
  },
  addEventListener(){},
  getElementById(id){
    if(!elements.has(id))elements.set(id,{open:false,close(){this.open=false;},showModal(){this.open=true;},addEventListener(){}});
    return elements.get(id);
  }
};
const el=k=>document.getElementById('privacy-'+k);
const fresh=()=>{elements.clear();startPrivacy();return window.genesiPrivacy;};
let p=fresh();
assert(el('dialog').open && !p.allowed('stats') && !p.allowed('art') && !p.allowed('yt'));
assert.equal(p.browserId(),null);
el('reject').onclick();
assert(jar.has('genesi_privacy_quiet'));
p=fresh();
assert(!el('dialog').open && !p.allowed('stats'));
p.open();
el('stats').checked=true;
el('save').onclick();
assert(p.allowed('stats')&&!p.allowed('art')&&!p.allowed('yt'));
const id=p.browserId();
assert.match(id,/^[a-f0-9]{32}$/);
assert.equal(fresh().browserId(),id);
el('reject').onclick();
assert(!jar.has('genesi_browser'));
el('accept').onclick();
assert(!jar.has('genesi_privacy_quiet'));
assert(fresh().allowed('yt'));
window.genesiPrivacy.browserId();
Object.defineProperty(navigator,'globalPrivacyControl',{value:true,configurable:true});
listeners.get('pageshow')();
assert(!jar.has('genesi_browser')&&!window.genesiPrivacy.allowed('stats'));
delete navigator.globalPrivacyControl;
jar.set('genesi_privacy','v2.'+Math.floor(Date.now()/1000)+'.1111');
assert(!fresh().allowed('stats'));
jar.set('genesi_privacy','v3.'+(Math.floor(Date.now()/1000)-91*86400)+'.1111');
assert(!fresh().allowed('stats')&&el('dialog').open);
console.log('Privacy tests passed');
jar.set('genesi_privacy','v3.'+Math.floor(Date.now()/1000)+'.1111');
p=fresh();
assert(!p.allowed('ga')&&p.allowed('stats')&&p.allowed('yt'));
el('accept').onclick();
assert(p.allowed('ga'));
el('reject').onclick();
assert(!p.allowed('ga'));
