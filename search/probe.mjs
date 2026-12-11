import { chromium } from 'playwright-core';
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const b=await chromium.launch({channel:'chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-blink-features=AutomationControlled']});
const c=await b.newContext({userAgent:UA,locale:'uz-UZ',viewport:{width:1440,height:900}});
await c.addInitScript(()=>{Object.defineProperty(navigator,'webdriver',{get:()=>undefined});});
for(const [n,u] of [['UZUM','https://uzum.uz/uz/search?query=iphone%2015'],['ASAXIY','https://asaxiy.uz/uz/product?search=iphone%2015'],['YANDEX','https://market.yandex.uz/search?text=iphone%2015']]){
 const p=await c.newPage();
 try{ const r=await p.goto(u,{waitUntil:'domcontentloaded',timeout:45000}); await p.waitForTimeout(4000);
  console.log(n,'status',r&&r.status(),'url',p.url().slice(0,90),'title',(await p.title()).slice(0,60));
  const t=await p.evaluate(()=>document.body.innerText.slice(0,200).replace(/\s+/g,' '));
  console.log(' text:',t);
 }catch(e){console.log(n,'ERR',e.message.slice(0,120));}
 await p.close();
}
await b.close();
