// Runs during deployment so new static pages inherit the same integration.
const fs=require('fs'),path=require('path');
const {injectMetaPixel}=require('../server/functions/_meta-pixel-html');
const exclude=new Set(['node_modules','.git','.vercel','server','scripts','tests','test','vendor','__pycache__']);
let seen=0,updated=0,existing=0;
function walk(dir){
  for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
    if(ent.isSymbolicLink()||ent.name.startsWith('.')||exclude.has(ent.name))continue;
    const p=path.join(dir,ent.name);
    if(ent.isDirectory()){walk(p);continue}
    if(!ent.isFile()||!/\.html?$/i.test(ent.name))continue;
    const html=fs.readFileSync(p,'utf8'), next=injectMetaPixel(html);
    if(!/<(?:html\b|!doctype\s+html\b)/i.test(html))continue;
    seen++;
    if(next!==html){fs.writeFileSync(p,next);updated++}
    else if(/data-fuse-meta-pixel=|fbq\s*\(\s*['"]init['"]\s*,\s*['"]1572886284692299['"]/.test(html))existing++;
    else console.warn('[meta-pixel] HTML without injectable head:',p);
  }
}
walk(path.resolve(__dirname,'..'));
if(!seen||seen!==updated+existing)throw Error('Meta Pixel installation incomplete: '+JSON.stringify({seen,updated,existing}));
console.log('[meta-pixel] '+updated+' HTML documents updated; '+existing+' already installed; '+seen+' checked');
