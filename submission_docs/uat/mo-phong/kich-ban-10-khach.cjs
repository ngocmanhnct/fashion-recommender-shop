// Kịch bản chạy bằng máy (Playwright), KHÔNG phải người dùng thật. Cách chạy: README.md cùng thư mục.
const { chromium, devices } = require('playwright'); const fs = require('fs');
const BASE='http://localhost:3000', API='http://localhost:8080'; const round=process.argv[2]; const only=process.argv[3];
const PC={viewport:{width:1366,height:768},locale:'vi-VN'}, PHONE={...devices['iPhone 13'],locale:'vi-VN'}, AND={...devices['Pixel 7'],locale:'vi-VN'}, TAB={...devices['iPad Mini'],locale:'vi-VN'};
delete PHONE.defaultBrowserType;
// q: các từ khóa gõ lần lượt; cat: danh mục đúng; max: giá tối đa; prefs: đáp án khảo sát; w: thao tác lệch có chủ đích
const P=[
 {id:'K01',ten:'Khách một',dev:PC,q:['giày thể thao nam'],cat:['Giày thể thao nam'],max:1000000,prefs:['Tìm đồ nam cho bản thân','Giày thể thao','Vải canvas','Năng động, thể thao','Đi học','Thể thao, vận động','Giá hợp lý','Từ 200.000đ đến 500.000đ','Chờ giảm giá rồi mới mua'],sex:'nam'},
 {id:'K02',ten:'Khách hai',dev:PHONE,q:['áo khoác nữ'],cat:['Áo khoác nữ'],max:1500000,prefs:['Tìm đồ nữ cho bản thân','Quần áo','Áo khoác','Vừa vặn, dễ mặc','Thanh lịch, công sở','Đi làm','Bền, chất lượng tốt','Từ 4 sao','Từ 500.000đ đến 1.000.000đ'],sex:'nữ'},
 {id:'K03',ten:'Khách ba',dev:PC,q:['quần jean nam','quần dài nam'],cat:['Quần dài nam'],max:1000000,prefs:['Tìm đồ nam cho bản thân','Quần áo','Quần dài','Ôm gọn người','Lịch lãm, công sở','Đi làm','Đang thịnh hành, nhiều người mua','Từ 200.000đ đến 500.000đ'],sex:'nam',w:['chuachon','huyhut']},
 {id:'K04',ten:'Khách bốn',dev:PHONE,q:['đầm dự tiệc','đầm'],cat:['Váy đầm nữ'],max:1500000,prefs:['Tìm đồ nữ cho bản thân','Quần áo','Váy đầm','Rộng rãi, thoải mái','Sang trọng, nổi bật','Đi tiệc, sự kiện','Bền, chất lượng tốt','Không quan tâm','Trên 1.000.000đ'],sex:'nữ',w:['mklech','sdtcach']},
 {id:'K05',ten:'Khách năm',dev:AND,q:['giay sneaker nam'],cat:['Giày thể thao nam'],max:700000,prefs:['Tìm đồ nam cho bản thân','Giày thể thao','Lưới thoáng khí','Cá tính, phong cách Hàn Quốc','Đi chơi, dạo phố','Đang thịnh hành, nhiều người mua','Từ 500.000đ đến 1.000.000đ'],sex:'nam',w:['khach']},
 {id:'K06',ten:'Khách sáu',dev:PC,q:['balo laptop','balo'],cat:['Balo thời trang'],max:1000000,prefs:['Tìm đồ nữ cho bản thân','Balo, vali, đồ du lịch','Lớn, đựng laptop hay nhiều đồ','Đơn giản, dễ phối đồ','Đi học','Giá hợp lý','Từ 200.000đ đến 500.000đ','Tìm món tương tự rẻ hơn'],sex:'nữ',w:['khach','mathuong']},
 {id:'K07',ten:'Khách bảy',dev:PC,q:['kính râm','kính mát'],cat:['Kính mát'],max:500000,prefs:['Tìm đồ nam cho bản thân','Nón, kính, vớ và phụ kiện khác','Cổ điển, vintage','Du lịch, công tác','Giá hợp lý','Dưới 200.000đ','Vẫn mua nếu thật sự thích'],sex:'nam',w:['mkyeu','gianguoc']},
 {id:'K08',ten:'Khách tám',dev:AND,q:['ví da nam','ví nam'],cat:['Ví nam'],max:1000000,prefs:['Tìm quà tặng người khác','Nam','Ví, thắt lưng','Đi làm','Từ 500.000đ đến 1.000.000đ'],sex:'nam',w:['timdangnhap']},
 {id:'K09',ten:'Khách chín',dev:TAB,q:['mũ nam','nón nam'],cat:['Nón nam'],max:500000,prefs:['Tìm đồ nam cho bản thân','Nón, kính, vớ và phụ kiện khác','Không theo gu nào cố định','Đi chơi, dạo phố','Giá hợp lý','Dưới 200.000đ','Chờ giảm giá rồi mới mua'],sex:'nam',w:['sdtsai']},
 {id:'K10',ten:'Khách mười',dev:PC,q:['váy hoa','váy'],cat:['Váy đầm nữ','Chân váy nữ'],max:1000000,prefs:['Tìm đồ nữ cho bản thân','Quần áo','Chân váy','Váy đầm','Nữ tính, dễ thương','Đi chơi, dạo phố','Đang thịnh hành, nhiều người mua','Từ 200.000đ đến 500.000đ'],sex:'nữ',w:['masai']},
];
async function api(p,t){const r=await fetch(API+p,{headers:t?{Authorization:'Bearer '+t}:{}});return r.ok?r.json():{status:r.status}}
async function person(browser,p){
 const ctx=await browser.newContext(p.dev), page=await ctx.newPage(); page.setDefaultTimeout(12000);
 const out={id:p.id,tasks:{},err:[],overflow:[]}; let n=0,wrong=0,notes=[],prod=null; const w=p.w||[];
 page.on('pageerror',e=>out.err.push('js '+e.message)); page.on('response',r=>{if(r.status()>=500)out.err.push(r.status()+' '+r.url())});
 const email=`${p.id.toLowerCase()}-${round}-${Date.now()}@uat.test`, pass='Uat1'+Math.random().toString(36).slice(2,12);
 const click=async l=>{await l.click();n++}, fill=async(l,v)=>{await l.fill(v);n++}, idle=async()=>{await page.waitForLoadState('networkidle');await page.waitForTimeout(150)};
 const shot=async s=>{await page.screenshot({path:`${process.env.TMPDIR||"/tmp"}/${round}-${p.id}-${s}.png`})};
 const flow=async where=>{const o=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);if(o>1)out.overflow.push(where+' +'+o+'px')};
 const notice=async()=>{const b=page.getByRole('button',{name:'Để sau'});if(await b.isVisible().catch(()=>false)){await click(b)}};
 const nav=async name=>{await click(page.getByRole('navigation',{name:'Tài khoản'}).getByRole('link',{name}));await idle()};
 const drawerOr=async name=>{const l=page.getByRole('navigation',{name:'Tài khoản'}).getByRole('link',{name});if(await l.isVisible().catch(()=>false)){await click(l)}else{await click(page.getByRole('button',{name:'Mở menu'}));await page.waitForTimeout(350);await click(page.locator('.drawer-account').getByRole('link',{name}))}await idle()};
 const tok=()=>page.evaluate(()=>{for(const k of Object.keys(localStorage)){const m=(localStorage[k]||'').match(/eyJ[\w-]+\.[\w-]+\.[\w-]+/);if(m)return m[0]}return null});
 async function task(k,f){n=0;wrong=0;notes=[];let ok=false;const t0=Date.now();try{ok=await f()}catch(e){notes.push('LỖI: '+e.message.split('\n')[0]);await shot(k+'-loi')}await flow(k);out.tasks[k]={ok:!!ok,steps:n,wrong,ms:Date.now()-t0,notes}}
 const register=async()=>{const f=async(a,b)=>{await fill(page.getByLabel('Họ và tên'),p.ten);await fill(page.getByLabel('Email'),email);await fill(page.getByLabel(/^Mật khẩu/),a);await fill(page.getByLabel('Nhập lại mật khẩu'),b);await click(page.getByRole('main').getByRole('button',{name:'Đăng ký'}));await idle()};
   if(w.includes('mklech')){await f(pass,pass+'x');wrong++;notes.push('Nhập lại mật khẩu lệch, trang báo: '+((await page.locator('.field-error').allInnerTexts()).join('; ')))}
   if(w.includes('mkyeu')){await f('matkhau','matkhau');wrong++;notes.push('Mật khẩu yếu, trang báo: '+((await page.locator('.field-error').allInnerTexts()).join('; ')))}
   await f(pass,pass); for(let i=0;i<50&&!(await tok());i++)await page.waitForTimeout(100); await idle(); if(!(await tok()))throw new Error('chưa đăng ký được: '+(await page.locator('.alert,.field-error').allInnerTexts()).join(';'))};
 const T1=()=>task('T1',async()=>{
   await page.goto(BASE);await idle();await notice();out.first=null;
   for(let i=0;i<p.q.length;i++){
     await fill(page.getByLabel('Tìm sản phẩm'),p.q[i]);await page.getByLabel('Tìm sản phẩm').press('Enter');n++;await idle();await notice();
     const r=await api('/api/products?size=20&keyword='+encodeURIComponent(p.q[i])); const good=r.content.filter(c=>p.cat.includes(c.categoryName)).length;
     if(i===0){out.first={q:p.q[0],total:r.totalElements,good,shown:r.content.length};await shot('T1-tim')}
     if(good>0&&good>=r.content.length/2)break; wrong++;notes.push(`Từ khóa "${p.q[i]}": ${r.totalElements} kết quả, ${good}/${r.content.length} đúng loại`);
   }
   const tog=page.getByRole('button',{name:/^Bộ lọc/}); const open=async()=>{if(await tog.isVisible()&&await tog.getAttribute('aria-expanded')==='false')await click(tog)};
   await open();
   if(w.includes('gianguoc')){await fill(page.getByLabel('Giá thấp nhất'),'900000');await fill(page.getByLabel('Giá cao nhất'),'100000');await click(page.getByRole('button',{name:'Áp dụng'}));wrong++;notes.push('Gõ ngược giá, trang báo: '+(await page.locator('.field-error').first().innerText()));await fill(page.getByLabel('Giá thấp nhất'),'')}
   await fill(page.getByLabel('Giá cao nhất'),String(p.max));await click(page.getByRole('button',{name:'Áp dụng'}));await idle();
   const cards=page.locator('main a.product-card'); const ids=await cards.evaluateAll(a=>a.map(x=>x.getAttribute('href').split('/').pop()));
   for(let i=0;i<ids.length;i++){const d=await api('/api/products/'+ids[i]);if(p.cat.includes(d.category.name)&&d.minPrice<=p.max&&d.variants.some(v=>v.stock>=2&&v.price<=p.max)){prod=d;await click(cards.nth(i));await idle();break}}
   if(!prod)throw new Error('không thấy sản phẩm phù hợp'); await shot('T1-chitiet');
   return page.url().endsWith('/products/'+prod.id)});
 const T2=()=>task('T2',async()=>{
   if(!(await tok())){await drawerOr('Đăng ký');await register()}
   if(!page.url().endsWith('/')){await click(page.getByRole('banner').getByRole('link',{name:/Fashion Shop/}));await idle()}
   const st=page.locator('.survey-notice-start'); if(await st.isVisible().catch(()=>false))await click(st); else {await click(page.locator('.site-footer').getByRole('link',{name:'Làm khảo sát sở thích'}))}
   await idle();await page.locator('.survey-question').waitFor(); let qs=0;
   while(await page.locator('.survey-question').isVisible()&&qs<15){qs++;const b=page.locator('.survey-options button');const L=(await b.allInnerTexts()).map(s=>s.trim());let pick=L.map((l,i)=>p.prefs.some(f=>l===f||l.endsWith(f)&&l.length<f.length+4)?i:-1).filter(i=>i>=0);
     if(!pick.length){pick=[L.findIndex(l=>/Không quan trọng|gợi ý giúp|Không theo gu/.test(l))];if(pick[0]<0)pick=[0]}
     const t=await page.locator('.survey-question').innerText();if(!/món gì|dịp nào|loại quần áo|việc gì/.test(t))pick=pick.slice(0,1);
     for(const i of pick)await click(b.nth(i));await click(page.getByRole('button',{name:'Tiếp tục'}));for(let i=0;i<80;i++){const h=page.locator('.survey-question');if(!(await h.count())||(await h.innerText().catch(()=>''))!==t)break;await page.waitForTimeout(100)}await idle()}
   await page.locator('.survey-result').waitFor();await shot('T2-kq');
   const ids=await page.locator('.survey-result a.product-card').evaluateAll(a=>a.map(x=>x.getAttribute('href').split('/').pop()));
   const ds=[];for(const i of ids)ds.push(await api('/api/products/'+i)); const other=p.sex==='nam'?/ nữ$/:/ nam$/; const bad=ds.filter(d=>other.test(d.category.name)).length;
   out.survey={questions:qs,n:ids.length,bad,inBudgetCats:[...new Set(ds.map(d=>d.category.name))]};notes.push(`${qs} câu, ${ids.length} gợi ý, ${bad} sai giới tính`);
   return ids.length===8&&bad===0});
 const pickVariant=async()=>{const v=prod.variants.filter(v=>v.stock>=2&&v.price<=p.max).sort((a,b)=>b.stock-a.stock)[0];const fs_=page.locator('fieldset.variant-tier');const c=await fs_.count();const vals=[v.option1Value,v.option2Value];for(let i=0;i<c;i++)await click(fs_.nth(i).getByRole('button',{name:vals[i],exact:true}));return v};
 const T3=()=>task('T3',async()=>{
   if(!page.url().endsWith('/products/'+prod.id)){await page.goBack();await page.goto(BASE+'/products/'+prod.id);await idle()}
   const add=page.getByRole('button',{name:'Thêm vào giỏ hàng'});
   if(w.includes('chuachon')){await click(add);wrong++;notes.push('Bấm thêm khi chưa chọn phân loại, trang báo: '+(await page.locator('.add-to-cart .alert').innerText()))}
   const v=await pickVariant();await click(page.getByRole('button',{name:'Tăng số lượng'}).first());await click(add);await page.getByText('Đã thêm vào giỏ hàng.').waitFor();await nav(/Giỏ hàng/);await shot('T3-gio');
   const q=await page.getByRole('main').getByRole('textbox',{name:/Số lượng/}).or(page.getByRole('main').getByRole('spinbutton',{name:/Số lượng/})).first().inputValue();out.variant=[v.option1Value,v.option2Value].filter(Boolean).join(' – ');
   return q==='2'&&(await page.getByRole('main').innerText()).includes(prod.name)});
 const T4=()=>task('T4',async()=>{
   if(!page.url().endsWith('/cart')){await nav(/Giỏ hàng/)}
   await click(page.getByRole('button',{name:'Mua hàng'}));await idle();
   if(page.url().includes('/login')){notes.push('Bị chuyển tới đăng nhập, bấm Đăng ký');await click(page.getByRole('main').getByRole('link',{name:/Đăng ký/}));await idle();await register();notes.push('Sau đăng ký về '+new URL(page.url()).pathname)}
   if(!page.url().endsWith('/checkout'))throw new Error('không về trang thanh toán');
   const addr=async ph=>{await fill(page.getByLabel('Tên người nhận'),p.ten);await fill(page.getByLabel('Số điện thoại'),ph);await fill(page.getByLabel(/^Địa chỉ \(/),'1 Võ Văn Ngân, Thủ Đức, TP.HCM');await click(page.getByRole('button',{name:'Lưu địa chỉ'}));await idle()};
   if(w.includes('sdtsai')){await addr('12345');wrong++;notes.push('Số điện thoại 12345, trang báo: '+(await page.locator('.address-form .field-error').first().innerText()))}
   await addr(w.includes('sdtcach')?'0901 234 567':'0901234567');
   const code=async c=>{await fill(page.getByLabel('Mã giảm giá'),c);await click(page.getByRole('button',{name:'Áp dụng'}));await idle()};
   if(w.includes('masai')){await code('THUNGHIEM10');wrong++;notes.push('Mã sai, trang báo: '+(await page.locator('.voucher-box .field-error').innerText()))}
   await code(w.includes('mathuong')?'thunghiem':'THUNGHIEM');await page.getByText('Đã áp dụng mã').waitFor();await shot('T4-thanhtoan');
   await click(page.getByRole('button',{name:'Đặt hàng',exact:true}));await page.waitForURL(/\/orders\/\d+/);await idle();await shot('T4-don');out.order=page.url().split('/').pop();
   const o=await api('/api/orders/'+out.order,await tok());out.total=o.total;return o.discount>0&&o.paymentMethod==='COD'&&o.status==='PENDING'&&o.items[0].quantity===2});
 const T5=()=>task('T5',async()=>{
   await click(page.getByRole('banner').getByRole('link',{name:/Fashion Shop/}));await idle();await notice();await nav('Đơn hàng');await click(page.locator('a.order-card').first());await idle();
   const c=page.getByRole('button',{name:'Hủy đơn hàng'});if(w.includes('huyhut')){page.once('dialog',d=>d.dismiss());await click(c);wrong++;await page.waitForTimeout(200);notes.push('Bấm hủy rồi đổi ý ở hộp xác nhận, đơn vẫn giữ')}
   page.once('dialog',d=>d.accept());await click(c);n++;await page.locator('.status-cancelled').waitFor();await shot('T5');return (await api('/api/orders/'+out.order,await tok())).status==='CANCELLED'});
 const T6=()=>task('T6',async()=>{
   if(w.includes('timdangnhap')){await page.evaluate(()=>localStorage.clear())}
   await page.goto(BASE+'/products/'+prod.id);await idle();const h=page.locator('.wishlist-btn');await click(h);
   if(w.includes('timdangnhap')){await page.waitForURL(/login/);notes.push('Chưa đăng nhập, bị chuyển tới trang đăng nhập');await fill(page.getByLabel('Email'),email);await fill(page.getByLabel('Mật khẩu',{exact:true}),pass);await click(page.getByRole('main').getByRole('button',{name:'Đăng nhập'}));await idle();
     const back=page.url().endsWith('/products/'+prod.id);const liked=await page.locator('.wishlist-btn.is-liked').waitFor({timeout:2500}).then(()=>'true',()=>'false');notes.push(`Đăng nhập xong ${back?'về đúng sản phẩm':'về '+page.url()}, ${liked==='true'?'đã lưu sẵn':'chưa lưu, phải bấm lại'}`);if(liked!=='true'){wrong++;await click(h)}}
   await page.locator('.wishlist-btn.is-liked').waitFor();await nav('Yêu thích');await shot('T6');return await page.locator(`main a[href="/products/${prod.id}"]`).first().isVisible()});
 await T1(); if(w.includes('khach')){await T3();await T4();await T2()}else{await T2();await T3();await T4()} await T5();await T6();
 out.product=prod&&`${prod.name} (${prod.category.name})`;await ctx.close();return out}
(async()=>{const b=await chromium.launch();const L=P.filter(p=>!only||only.split(',').includes(p.id)),res=[];const q=[...L];
 await Promise.all([0,1,2].map(async()=>{while(q.length){const p=q.shift();res.push(await person(b,p))}}));res.sort((a,b)=>a.id<b.id?-1:1);
 fs.writeFileSync(`ket-qua/10-khach-${round}${only?'-thu':''}.json`,JSON.stringify(res,null,1));await b.close();
 for(const r of res){console.log(r.id,r.product,'|',JSON.stringify(r.first),r.total,JSON.stringify(r.survey),r.err.slice(0,3),r.overflow);for(const k of ['T1','T2','T3','T4','T5','T6']){const t=r.tasks[k];console.log('  ',k,t.ok?'ĐẠT':'KHÔNG',t.steps,'bước',t.wrong,'lệch',t.ms+'ms',t.notes.join(' / '))}}})();
