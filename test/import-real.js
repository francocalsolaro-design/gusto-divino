const fs=require('fs'),zlib=require('zlib');
const O=require('../js/ods.js'),E=require('../js/engine.js');
(async()=>{
 const buf=fs.readFileSync(process.argv[2]);
 const t=Date.now();
 const sheets=await O.readOdsFile(buf,async d=>zlib.inflateRawSync(Buffer.from(d)));
 const {db,report}=O.importGusto(sheets);
 console.log('ms',Date.now()-t, JSON.stringify(report));
 console.log(db.settings, db.products.slice(0,2), db.costi.slice(0,2).map(c=>JSON.stringify(c)), db.calcolatrice);
 const e=E.createEngine(db,'2026-12-12');
 console.log(JSON.stringify(e.dashboard(2027).anno), e.costiAnno(2027).A5);
})();
