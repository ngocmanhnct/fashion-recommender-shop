# Kịch bản chạy bằng máy, KHÔNG phải người dùng thật. Cách chạy: README.md cùng thư mục.
# đi ngẫu nhiên cây khảo sát, kiểm tra: đủ 8, đúng giới tính, có đúng loại đã chọn, lỗi HTTP
import json,random,urllib.request,urllib.error,collections,sys
from concurrent.futures import ThreadPoolExecutor
A='http://localhost:8080'
S=json.load(urllib.request.urlopen(A+'/api/survey')); Q={q['code']:q for q in S['questions']}
B=None
def post(p,b):
    r=urllib.request.Request(A+p,json.dumps(b).encode(),{'Content-Type':'application/json'})
    try: return 200,json.load(urllib.request.urlopen(r))
    except urllib.error.HTTPError as e: return e.code,json.load(e)
def walk(rng):
    ans=[];stack=[S['startQuestionCode']];
    while stack:
        q=Q[stack.pop()]
        o=rng.choice([x for x in q['options']]); ch=[o]
        if q['answerType']=='MULTIPLE' and o['code']!='ANY' and rng.random()<.35:
            ch+=rng.sample([x for x in q['options'] if x['code'] not in(o['code'],'ANY')],rng.randint(1,min(2,q['maxChoices']-1)))
        ans.append({'questionCode':q['code'],'optionCodes':[c['code'] for c in ch]})
        nx=ch[0]['nextQuestionCode'] or q['nextQuestionCode']
        if nx: stack.append(nx)
        for d in reversed(list(dict.fromkeys(c['detailQuestionCode'] for c in ch if c.get('detailQuestionCode')))):
            if d not in stack: stack.append(d)
    return ans
def one(i):
    rng=random.Random(i);a=walk(rng);s,d=post('/api/survey/evaluate',{'answers':a});return a,s,d
C={'TSHIRT':'Áo thun','SHIRT':'Áo sơ mi','KNIT':'Áo len','JACKET':'Áo khoác','TROUSERS':'Quần dài','SHORTS':'Quần short','DRESS':'Váy đầm','SKIRT':'Chân váy','SWIM':'Đồ bơi','HOME':'Đồ'}
n=int(sys.argv[1]);c=collections.Counter();ex=collections.defaultdict(list)
with ThreadPoolExecutor(4) as ex_:
    for a,s,d in ex_.map(one,range(n)):
        m={x['questionCode']:x['optionCodes'] for x in a}
        if s!=200: c['http %s %s'%(s,d.get('detail'))]+=1; ex['http'].append(a); continue
        c['ok']+=1; P=d['products']; cats=[p['product']['categoryName'] for p in P]
        sex=m['Q1'][0]; sx={'SELF_MALE':'nam','SELF_FEMALE':'nữ'}.get(sex) or {'MALE':'nam','FEMALE':'nữ'}.get(m.get('G1',['?'])[0])
        if len(P)!=8: c['không đủ 8']+=1; ex['n8'].append((a,len(P)))
        if sx and any(k.endswith({'nam':' nữ','nữ':' nam'}[sx]) for k in cats): c['sai giới']+=1; ex['gt'].append((a,cats))
        t=next((m[k] for k in('N1','F1','GN','GF') if k in m),['ANY']); det=m.get('NC') or m.get('FC')
        if t==['CLOTHES'] and det and det!=['ANY']:
            c['chọn loại quần áo cụ thể']+=1; w=[C[x] for x in det]; g=sum(any(k.startswith(y) for y in w) for k in cats)
            if g<4: c['dưới nửa đúng loại']+=1; ex['loai'].append((m,cats))
print(c)
for k,v in ex.items():
    print('==',k,len(v))
    for x in v[:7]: print('  ',json.dumps(x,ensure_ascii=False)[:600])
