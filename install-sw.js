// Network-only navigation inside this project's own scope. No records or pages are cached.
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const req=event.request;if(req.method!=='GET'||req.mode!=='navigate')return;
 const url=new URL(req.url),root=new URL(self.registration.scope);
 if(url.origin!==root.origin||(url.pathname!==root.pathname&&url.pathname!==root.pathname+'index.html'))return;
 event.respondWith(fetch(req,{cache:'no-store'}).catch(()=>new Response(
 '<!doctype html><html lang="lo"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><body style="font:16px system-ui;padding:22px"><h1>ບໍ່ມີອິນເຕີເນັດ</h1><p>ເຊື່ອມຕໍ່ແລ້ວລອງໃໝ່</p><button onclick="location.reload()">ລອງໃໝ່</button></body></html>',
 {status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
 )));
});
