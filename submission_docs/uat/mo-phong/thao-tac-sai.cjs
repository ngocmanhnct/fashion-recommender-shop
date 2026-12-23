// Kịch bản chạy bằng máy (Playwright), KHÔNG phải người dùng thật. Cách chạy: README.md cùng thư mục.
const {api,khach,admin}=require('./lib.cjs');
const kq=[];function ck(ten,r,ok,exp){const s=Array.isArray(ok)?ok:[ok];const d=s.includes(r.s);kq.push(d);console.log((d?'ĐẠT ':'LỆCH')+' '+ten+' → '+r.s+(d?'':' mong '+s)+' '+(r.s>=400?JSON.stringify(r.b?.errors||r.b?.detail||r.b).slice(0,130):(exp?exp(r.b):'')))}
const eq=(ten,a,b)=>{const d=JSON.stringify(a)===JSON.stringify(b);kq.push(d);console.log((d?'ĐẠT ':'LỆCH')+' '+ten+': '+JSON.stringify(a)+(d?'':' mong '+JSON.stringify(b)))};
(async()=>{
const ad=await admin(),k=await khach(),k2=await khach('Khách Hai');
const dc={recipientName:'Nguyễn Thử',phone:'0901234567',addressDetail:'1 Võ Văn Ngân, Thủ Đức, TP. Hồ Chí Minh',isDefault:false};
let r=await api('GET','/api/products?size=48');const ps=r.b.content;
// tìm kiếm
for(const [t,q,s] of [['từ khóa toàn ký tự lạ','%25%27%22%3B--',200],['từ khóa rất dài','a'.repeat(101),400],['từ khóa emoji','%F0%9F%91%9F',200],['khoảng trắng','%20%20',200]])ck('tìm '+t,await api('GET','/api/products?keyword='+q),s,b=>b.totalElements);
ck('trang âm',await api('GET','/api/products?page=-1'),400);ck('trang chữ',await api('GET','/api/products?page=abc'),400);ck('size 0',await api('GET','/api/products?size=0'),400);ck('size 1000',await api('GET','/api/products?size=1000'),400);ck('sort lạ',await api('GET','/api/products?sort=XYZ'),400);
ck('giá ngược',await api('GET','/api/products?minPrice=500000&maxPrice=100'),400);ck('sp không có',await api('GET','/api/products/99999999'),404);ck('sp chữ',await api('GET','/api/products/abc'),400);
// tài khoản
ck('email trùng khác hoa thường',await api('POST','/api/auth/register',{...k,email:k.email.toUpperCase()}),[409,400]);
ck('email có dấu cách',await api('POST','/api/auth/register',{...k,email:' a b@x.vn '}),400);ck('tên trống',await api('POST','/api/auth/register',{email:'zz@uat.test',password:'Thu12345x',fullName:'   '}),400);
ck('body hỏng',await api('POST','/api/auth/login','{x'),400);ck('đăng nhập hoa thường',await api('POST','/api/auth/login',{email:k.email.toUpperCase(),password:k.password}),200);
ck('token hỏng',await api('GET','/api/cart',undefined,'abc.def.ghi'),401);ck('khách vào admin',await api('GET','/api/admin/orders',undefined,k.t),403);
ck('ngày sinh tương lai',await api('PUT','/api/auth/me',{fullName:'A',birthdate:'2030-01-01'},k.t),400);ck('ngày sinh 1800',await api('PUT','/api/auth/me',{fullName:'A',birthdate:'1800-01-01'},k.t),400);
ck('tên HTML',await api('PUT','/api/auth/me',{fullName:'<img src=x onerror=alert(1)>'},k.t),[200,400]);
// giỏ
const chon=async(min=5)=>{for(const p of ps.slice(Math.floor(Math.random()*20))){const d=(await api('GET','/api/products/'+p.id)).b;const v=d.variants.find(v=>v.stock>=min);if(v)return{p:d,v}}};
const x=await chon(6);const V=x.v.id;
ck('thêm 0',await api('POST','/api/cart/items',{variantId:V,quantity:0},k.t),400);ck('thêm -1',await api('POST','/api/cart/items',{variantId:V,quantity:-1},k.t),400);ck('thêm 1.5',await api('POST','/api/cart/items',{variantId:V,quantity:1.5},k.t),400);ck('thêm 1000',await api('POST','/api/cart/items',{variantId:V,quantity:1000},k.t),[400,409]);ck('biến thể lạ',await api('POST','/api/cart/items',{variantId:99999999,quantity:1},k.t),404);
ck('đặt khi giỏ trống',await api('POST','/api/orders',{addressId:1,paymentMethod:'COD',idempotencyKey:'a'.repeat(20),expectedTotal:1},k.t),[400,404,409]);
// địa chỉ
ck('sđt sai',await api('POST','/api/addresses',{...dc,phone:'12345'},k.t),400);let a=await api('POST','/api/addresses',dc,k.t);ck('địa chỉ đúng',a,[200,201]);
let ds=(await api('GET','/api/addresses',undefined,k.t)).b;const aid=ds[0].id;ck('sửa địa chỉ người khác',await api('PUT','/api/addresses/'+aid,dc,k2.t),404);ck('xóa địa chỉ người khác',await api('DELETE','/api/addresses/'+aid,undefined,k2.t),404);
for(let i=0;i<9;i++)await api('POST','/api/addresses',dc,k.t);ck('địa chỉ thứ 11',await api('POST','/api/addresses',dc,k.t),409);
// đơn song song cùng khóa
await api('POST','/api/cart/items',{variantId:V,quantity:2},k.t);let pv=await api('GET','/api/orders/preview',undefined,k.t);const tk=async v=>(await api('GET','/api/products/'+x.p.id)).b.variants.find(y=>y.id===v).stock;const t0=await tk(V);
const od={addressId:aid,paymentMethod:'COD',idempotencyKey:crypto.randomUUID(),expectedTotal:pv.b.totalAmount??pv.b.total};console.log('preview keys',Object.keys(pv.b).join());
let rs=await Promise.all([1,2,3,4,5].map(()=>api('POST','/api/orders',od,k.t)));console.log('5 lần bấm:',rs.map(y=>y.s+':'+(y.b.id??y.b.detail)).join(' | '));eq('bấm 5 lần 1 đơn',new Set(rs.filter(y=>y.s<300).map(y=>y.b.id)).size,1);eq('kho giảm 2',t0-await tk(V),2);
const oid=rs.find(y=>y.s<300)?.b.id;
ck('xem đơn người khác',await api('GET','/api/orders/'+oid,undefined,k2.t),404);ck('hủy đơn người khác',await api('POST',`/api/orders/${oid}/cancel`,undefined,k2.t),404);
rs=await Promise.all([1,2,3].map(()=>api('POST',`/api/orders/${oid}/cancel`,undefined,k.t)));console.log('hủy 3 lần:',rs.map(y=>y.s).join());eq('kho hoàn đúng',await tk(V),t0);
// ONLINE khi chưa cấu hình, giá lệch, mã sai
await api('POST','/api/cart/items',{variantId:V,quantity:1},k.t);pv=await api('GET','/api/orders/preview',undefined,k.t);const o=(e)=>({...od,idempotencyKey:crypto.randomUUID(),expectedTotal:pv.b.totalAmount??pv.b.total,...e});
ck('ONLINE chưa cấu hình',await api('POST','/api/orders',o({paymentMethod:'ONLINE'}),k.t),400);ck('tổng lệch',await api('POST','/api/orders',o({expectedTotal:1}),k.t),409);ck('mã sai',await api('POST','/api/orders',o({voucherCode:'KHONGCO'}),k.t),409);ck('địa chỉ người khác',await api('POST','/api/orders',o({addressId:aid}),k2.t),[404,409,400]);
// tranh món cuối
const v1=x.v;await api('PUT',`/api/admin/products/${x.p.id}/variants/${V}`,{option1Value:v1.option1Value,option2Value:v1.option2Value,skuCode:v1.skuCode,price:v1.price,stock:1},ad).then(q=>console.log('đặt kho=1',q.s,JSON.stringify(q.b).slice(0,120)));
const ks=await Promise.all([1,2,3,4].map(()=>khach()));const dd=[];for(const c of ks){await api('POST','/api/addresses',dc,c.t);await api('POST','/api/cart/items',{variantId:V,quantity:1},c.t);const q=(await api('GET','/api/orders/preview',undefined,c.t)).b;const w=(await api('GET','/api/addresses',undefined,c.t)).b[0].id;dd.push([c,{addressId:w,paymentMethod:'COD',idempotencyKey:crypto.randomUUID(),expectedTotal:q.totalAmount??q.total}])}
rs=await Promise.all(dd.map(([c,b])=>api('POST','/api/orders',b,c.t)));console.log('4 người tranh 1 món:',rs.map(y=>y.s+' '+(y.b.detail??'')).join(' | '));eq('đúng 1 người mua được',rs.filter(y=>y.s<300).length,1);eq('kho còn',await tk(V),0);
// admin đi từng bước, đánh giá
const w=rs.findIndex(y=>y.s<300),o1=rs[w].b.id,c1=dd[w][0];
ck('đánh giá trước khi nhận',await api('PUT',`/api/products/${x.p.id}/reviews/me`,{rating:5,comment:'ok'},c1.t),409);
ck('nhảy cóc trạng thái',await api('PUT',`/api/admin/orders/${o1}/status`,{status:'DELIVERED'},ad),[400,409]);
for(const s of ['PROCESSING','SHIPPING','DELIVERED'])ck('admin → '+s,await api('PUT',`/api/admin/orders/${o1}/status`,{status:s},ad),200);
ck('hủy đơn đã giao',await api('PUT',`/api/admin/orders/${o1}/status`,{status:'CANCELLED'},ad),[400,409]);ck('khách hủy đơn đã giao',await api('POST',`/api/orders/${o1}/cancel`,undefined,c1.t),409);
ck('đánh giá 6 sao',await api('PUT',`/api/products/${x.p.id}/reviews/me`,{rating:6},c1.t),400);ck('đánh giá 0 sao',await api('PUT',`/api/products/${x.p.id}/reviews/me`,{rating:0},c1.t),400);ck('đánh giá 5 sao',await api('PUT',`/api/products/${x.p.id}/reviews/me`,{rating:5,comment:'Tốt 👍 <b>x</b>'},c1.t),200);
// voucher admin
const vc={code:'T'+Date.now()%1e7,discountType:'PERCENT',discountValue:10,minOrderAmount:0,startDate:'2026-12-01T00:00:00',endDate:'2026-12-31T23:59:59'};
let vv=await api('GET','/api/admin/vouchers',undefined,ad);console.log('mẫu voucher',JSON.stringify(vv.b.content?.[0]??vv.b[0]));
// sp admin
const cat=(await api('GET','/api/categories')).b[0];
ck('danh mục trùng bỏ dấu',await api('POST','/api/admin/categories',{name:cat.name.toUpperCase()},ad),409);ck('danh mục trống',await api('POST','/api/admin/categories',{name:' '},ad),400);ck('xóa danh mục còn hàng',await api('DELETE','/api/admin/categories/'+cat.id,undefined,ad),409);
const sp={name:'Áo thử nghiệm',description:'x',categoryId:cat.id,variants:[{price:100000,stock:5}]};
ck('sp giá âm',await api('POST','/api/admin/products',{...sp,variants:[{price:-1,stock:5}]},ad),400);ck('sp tồn âm',await api('POST','/api/admin/products',{...sp,variants:[{price:1000,stock:-5}]},ad),400);ck('sp không biến thể',await api('POST','/api/admin/products',{...sp,variants:[]},ad),400);
let np=await api('POST','/api/admin/products',sp,ad);ck('tạo sp',np,[200,201]);ck('xóa sp',await api('DELETE','/api/admin/products/'+np.b.id,undefined,ad),[200,204]);ck('xem sp đã xóa',await api('GET','/api/products/'+np.b.id),404);
ck('dashboard ngày ngược',await api('GET','/api/admin/dashboard?from=2026-12-20&to=2026-12-01',undefined,ad),400);ck('dashboard',await api('GET','/api/admin/dashboard',undefined,ad),200);ck('nhóm lạ',await api('GET','/api/admin/segments/ABC',undefined,ad),404);
console.log(kq.filter(Boolean).length+'/'+kq.length);
})().catch(e=>console.log('HỎNG',e));
