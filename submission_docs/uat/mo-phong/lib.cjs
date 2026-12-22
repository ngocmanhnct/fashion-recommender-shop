// Kịch bản chạy bằng máy (Playwright), KHÔNG phải người dùng thật. Cách chạy: README.md cùng thư mục.
const A='http://localhost:8080',W='http://localhost:3000';
const adm=process.env.ADMIN_PASSWORD;
async function api(m,p,b,t){const r=await fetch(A+p,{method:m,headers:{...(b!==undefined?{'Content-Type':'application/json'}:{}),...(t?{Authorization:'Bearer '+t}:{})},body:b===undefined?undefined:typeof b==='string'?b:JSON.stringify(b)});let j=null;const x=await r.text();try{j=JSON.parse(x)}catch{j=x}return{s:r.status,b:j}}
let n=0;async function khach(ten='Khách Thử'){const c={email:`v2-${Date.now()}-${n++}@uat.test`,password:'Thu12345x',fullName:ten};const r=await api('POST','/api/auth/register',c);if(r.s>=300)throw new Error(JSON.stringify(r));return{...c,t:r.b.accessToken,r:r.b}}
async function admin(){const r=await api('POST','/api/auth/login',{email:process.env.ADMIN_EMAIL,password:adm});return r.b.accessToken}
module.exports={A,W,api,khach,admin};
