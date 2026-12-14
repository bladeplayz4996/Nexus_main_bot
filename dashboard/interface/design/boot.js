import {applyPreferences,readPreferences,getStorage} from './preferences.js';
applyPreferences(readPreferences(getStorage()),document.documentElement,window.matchMedia?.('(prefers-color-scheme: dark)'));
