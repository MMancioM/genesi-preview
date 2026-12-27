import {mount, flushSync} from 'svelte';
import './diagnostics.js';
import './style.css';
import App from './App.svelte';
import {startLanguage} from './language.js';
import {startPrivacy} from './privacy.js';
import {startSite} from './site.js';

document.getElementById('server-page')?.remove();
mount(App, {target: document.body});
flushSync();
startLanguage();
startPrivacy();
startSite();
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
