// Inspect the projection and hit testing in an in-memory test build only.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');

test('Every city uses the correct Atlas place and every galaxy record has an organization entry',async t=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../dist/index.html'),'utf8').replace(
   'return { paint, reset, scale };',
   `return {paint,reset,scale, audit:()=>({
     nodes:nodes.filter(n=>n.active).map(n=>({x:n.x,y:n.y,id:n.id,hit:nearest(n.x,n.y)?.id})),
     specks:specks.map(v=>v.source.record),
     width:viewWidth,height:h
   })};`
 );
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:html}));
 await page.goto('http://127.0.0.1/#map');
 const audit=()=>page.evaluate(()=>map.audit());
 const all=await audit();
 assert.equal(all.nodes.length,2303);
 assert.ok(all.nodes.every(n=>n.hit===n.id),'World map hit tests');
 const summary=await page.evaluate(()=>{
   const cityList=places.map(p=>organizations.scopes.get(p.id));
   return {complete:cityList.filter(s=>s.named>0).length,context:cityList.filter(s=>s.extra&&s.named===0).length,
      missing:places.filter(p=>{const scope=organizations.scopes.get(p.id);return scope.named+scope.missing!==p.total;}).length};
 });
 assert.deepEqual(summary,{complete:2285,context:18,missing:0});
 await page.fill('#query','USA');
 await page.press('#query','Enter');
 const us=await audit();
 assert.equal(us.nodes.length,940);
 assert.equal(new Set(us.nodes.map(n=>n.id)).size,940);
 for(const p of us.nodes){
   assert.equal(p.id,p.hit);
   assert.ok(p.x>=0&&p.y>=0&&p.x<=us.width&&p.y<=us.height);
 }
 const area=await page.locator('#space').boundingBox();
 const target=await page.evaluate(()=>places.find(p=>p.name==='Ashburn'&&p.country==='USA').id);
 const point=us.nodes.find(p=>p.id===target);
 await page.mouse.click(area.x+point.x,area.y+point.y);
 if(await page.locator('#inspector h2').innerText()!=='Ashburn')await page.locator('#nearby button').filter({hasText:'Ashburn'}).click();
 assert.equal(await page.locator('#inspector h2').innerText(),'Ashburn');
 await page.click('#city-table');
 assert.equal(await page.locator('#records tr').count(),940);
 await page.fill('#filter','Goyang-si');
 assert.equal(await page.locator('#records tr').count(),1);
 await page.click('#records button');
 assert.match(await page.locator('.participant').innerText(),/Magna PFV/);
 await page.click('nav [data-view=data]');
 await page.click('#show-places');
 await page.fill('#filter','Equinix');
 assert.match(await page.locator('#records').innerText(),/Ashburn/);
 await page.click('nav [data-view=galaxy]');
 const galaxy=await audit();
 assert.equal(galaxy.specks.length,9865);
 assert.ok(galaxy.specks.every(r=>r&&r.status&&r.country));
 assert.equal(galaxy.specks.filter(r=>!r.name).length,64);
 assert.equal(new Set(galaxy.specks.map(r=>r.name).filter(Boolean)).size,2709);
 assert.deepEqual(errors,[]);
});
