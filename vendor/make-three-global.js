// Bruk: node conv.js <three.module.min.js> <three.global.js>
const fs=require('fs');const [,, src, out]=process.argv;
const s=fs.readFileSync(src,'utf8');
const i=s.lastIndexOf('export{');const j=s.indexOf('}',i);
const list=s.slice(i+7,j).split(',').map(p=>{const m=p.trim().split(/\s+as\s+/);return (m[1]||m[0])+':'+m[0];});
fs.writeFileSync(out,'/* three.js r170 (MIT) - klassisk skript generert fra three.module.min.js; se three-LICENSE.txt */\n(function(){"use strict";\n'+s.slice(0,i)+'\n(typeof window!=="undefined"?window:globalThis).THREE={'+list.join(',')+'};\n})();\n');
console.log(list.length,'exports');
