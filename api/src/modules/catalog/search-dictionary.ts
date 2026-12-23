import { fold } from '../../core/text/normalize.js';

/** Nơi và cách so khớp 1 cách của điều kiện. */
export type MatchField =
  /** Đầu một từ trong tên sản phẩm, danh mục hoặc thương hiệu ("sneak" khớp "Sneaker"). */
  | 'NAME_PREFIX'
  /** Nguyên từ (hoặc cụm từ) trong tên sản phẩm, danh mục hoặc thương hiệu. */
  | 'NAME_WORD'
  /** Đầu một từ trong mô tả sản phẩm. */
  | 'DESCRIPTION'
  /** Một phân loại của sản phẩm bắt đầu bằng chữ này, vd "xanh" khớp màu "Xanh navy". */
  | 'COLOR'
  /** Danh mục dùng chung: tên danh mục không có từ "nam" hay "nữ", vd "Kính mát". */
  | 'UNISEX_CATEGORY';

export interface Match {
  field: MatchField;
  text: string;
}

/**
 * 1 điều kiện của từ khóa: sản phẩm khớp khi khớp ít nhất 1 cách. Từ khóa nhiều điều kiện thì phải
 * khớp mọi điều kiện.
 */
export type SearchTerm = Match[];

/** Số từ nhiều nhất của một cụm trong bảng. */
const MAX_PHRASE_WORDS = 4;

/**
 * Bảng từ đồng nghĩa của ô tìm kiếm (US-02): đổi cách gọi hằng ngày sang chữ có trong dữ liệu (danh
 * mục tiếng Việt, tên và mô tả sản phẩm H&M tiếng Anh).
 *
 * Mỗi dòng: các cách gọi cách nhau bằng dấu phẩy, rồi `=` và nghĩa. Nghĩa gồm các điều kiện nối bằng
 * `&` (phải khớp đủ), mỗi điều kiện gồm các cách khớp nối bằng `|`:
 * - `chữ`: nguyên từ trong tên sản phẩm, danh mục, thương hiệu; `chữ*`: đầu một từ trong các tên đó;
 * - `~chữ`: đầu một từ trong mô tả; `#chữ`: màu bắt đầu bằng chữ này;
 * - `?`: danh mục dùng chung cho nam và nữ;
 * - nghĩa rỗng: bỏ qua cụm này khi tìm (cửa hàng không có dữ liệu để lọc theo nó).
 *
 * Gõ không dấu vẫn khớp, trừ cách gọi có `!` ở đầu: bỏ dấu là trùng từ khác ("đỏ" và "đồ").
 */
const ENTRIES = `
nam = nam | ?
nữ = nữ | ?

sneaker, sneakers, giày sneaker = sneaker* | giày thể thao
chạy bộ, đi bộ, tập gym = runner* | running | giày thể thao
bốt, giày bốt, giày boot, giày boots = giày boots
guốc = giày cao gót | giày đế xuồng
dép lê = dép
cổ cao, cao cổ = ~high top | high top | ~ankle height | ~knee | knee*
dép kẹp, dép xỏ ngón, dép tông = dép & flip* | ~flip | ~toe post
quai hậu, dép quai hậu = sandal
giày bệt, giày đế bệt, đế bệt = giày búp bê | giày lười
giày mọi = giày lười
vải = canvas | ~canvas | ~cotton
đi biển = dép | sandal | đồ bơi
xăng đan, săng đan = sandal
giày công sở, giày đi làm = giày tây | giày lười | giày cao gót
giày dự tiệc, giày đi tiệc = giày tây | giày cao gót | giày búp bê

áo phông, áo t shirt, t shirt, tshirt = áo thun
áo len = áo len
áo gió = áo khoác & ~wind
áo phao = áo khoác & puffer | ~padded
áo vest, vest = blazer
áo công sở = áo sơ mi | blazer
áo măng tô, măng tô = áo khoác & coat | ~coat
áo tắm = đồ bơi nữ
áo ngực = đồ lót nữ & bra | ~bra
quần lót, áo lót = đồ lót
cổ tròn = ~round neck | ~round neckline
cổ tim, cổ chữ v = v neck | ~v neck
tay dài, dài tay = ~long sleeve
tay ngắn, ngắn tay, cộc tay = ~short sleeve
sát nách, không tay = ~sleeveless | ~vest top
hai dây, 2 dây = ~narrow shoulder strap | ~shoulder strap
ngắn = short | ~short
có mũ, liền mũ, có nón = hood* | ~hood
vải lanh, lanh, đũi = linen* | ~linen
croptop, crop top = crop* | ~crop
áo thể thao = áo & sport* | ~sport | sweat* | ~sweatshirt
cổ lọ = turtleneck | ~turtleneck | ~polo neck
jean, jeans, bò, denim = denim | jeans | ~denim | ~jeans
quần bò = quần & denim | jeans | ~denim | ~jeans
quần tây, quần âu, quần công sở = quần dài & ~suit | ~trouser | ~tailored | ~creas
kaki = chino* | ~chino | ~twill | kaki
quần đùi, quần sooc, quần soóc, quần soọc, quần sọt = quần short
quần thể thao = quần & jogger* | ~jogger | sweat* | ~sweatshirt
ống rộng, ống suông = wide | ~wide | ~straight
ống loe = flare* | ~flared
quần bơi = đồ bơi
quần ngủ, áo ngủ, váy ngủ = đồ ngủ
chữ a = a line | ~a line
bikini = đồ bơi & ~bikini
pyjama, pijama, pajama, đồ bộ = đồ ngủ
váy công sở, đầm công sở = váy & ~trouser | ~tailored | ~pleat | ~a line | ~woven
hoa, họa tiết, hoạ tiết = hoa | floral* | flower* | print* | ~patterned | ~print
kẻ, sọc, kẻ sọc = strip* | ~strip
caro, ca rô, kẻ caro = check | checked | ~check
xòe, xoè = ~flared | ~pleat | ~a line | ~bell
len = len | knit* | wool* | beanie | ~knit | ~wool
da = da | leather* | ~leather
da lộn = suede* | ~suede

ba lô, backpack, cặp sách = balo
laptop, đựng laptop, máy tính = laptop* | ~laptop | ~computer
ví, bóp = ví
ví cầm tay = ví
đựng thẻ = card* | ~card
túi đeo vai = túi & ~shoulder strap
túi đeo hông, túi bao tử = túi đeo chéo & bum* | waist | ~waist
túi cầm tay = túi & clutch* | ~clutch
vali = đồ du lịch

mũ, nón = nón
lưỡi trai, lưỡi chai, mũ lưỡi trai, nón lưỡi trai, mũ lưỡi chai, nón kết = nón & cap | ~cap
mũ phớt = nón & fedora | ~felt | hat
rộng vành = ~brim
kính râm, mắt kính, kính mắt = kính mát
khăn choàng, khăn quàng, khăn choàng cổ, khăn quàng cổ = khăn
tất, bít tất, tất chân, vớ = vớ
cổ ngắn = trainer* | sneaker* | ~trainer | ~ankle
dây nịt, dây lưng, nịt = thắt lưng
bao tay = găng tay
kẹp tóc, cột tóc, buộc tóc, dây buộc tóc, cài tóc, băng đô, bờm = phụ kiện tóc

đen, black = #đen | black
trắng, white = #trắng | white
!đỏ, red = #đỏ | red
xanh, blue, green = #xanh | blue | green
vàng, yellow = #vàng | yellow
hồng, pink = #hồng | pink
nâu, brown = #nâu | brown
xám, ghi, grey, gray = #xám | grey
cam, orange = #cam | orange
tím, purple = #tím | purple
be, kem, beige = #be | #trắng ngà | beige
bạc = #bạc | silver
xanh navy, xanh đen, xanh than, navy = #xanh navy | navy
xanh dương, xanh nước biển = #xanh dương | #xanh navy | blue
xanh lá, xanh lá cây = #xanh lá | green
xanh ngọc = #xanh ngọc | turquoise

đi, cho, có, và, kiểu, loại, cái, chiếc, đôi, mẫu, đẹp, giá rẻ, rẻ =
đi học, đi làm, đi chơi, dự tiệc, đi tiệc, công sở, hằng ngày, hàng ngày, thời trang =
`;

/** Cách gọi gõ đủ dấu → các điều kiện. */
const EXACT = new Map<string, SearchTerm[]>();
/** Cách gọi đã bỏ dấu → các điều kiện, dùng khi khách gõ không dấu. */
const UNACCENTED = new Map<string, SearchTerm[]>();

const split = (text: string, separator: string) =>
  text
    .split(separator)
    .map((s) => s.trim())
    .filter(Boolean);

function toMatch(text: string): Match {
  if (text === '?') return { field: 'UNISEX_CATEGORY', text: '' };
  if (text.startsWith('~')) return { field: 'DESCRIPTION', text: text.slice(1) };
  if (text.startsWith('#')) return { field: 'COLOR', text: text.slice(1) };
  if (text.endsWith('*')) return { field: 'NAME_PREFIX', text: text.slice(0, -1) };
  return { field: 'NAME_WORD', text };
}

/** Nghĩa chỉ có 1 điều kiện thì sản phẩm có sẵn chính cách gọi đó trong tên cũng khớp. */
function orKeyItself(key: string, meaning: SearchTerm[]): SearchTerm[] {
  if (meaning.length !== 1) return meaning;
  const known = meaning[0].some((m) => m.field === 'NAME_WORD' && m.text === key);
  return known ? meaning : [[...meaning[0], { field: 'NAME_WORD', text: key }]];
}

for (const line of ENTRIES.split('\n').filter((l) => l.trim())) {
  const at = line.indexOf('=');
  const meaning = split(line.slice(at + 1), '&').map((term) => split(term, '|').map(toMatch));
  for (const name of split(line.slice(0, at), ',')) {
    const accentsRequired = name.startsWith('!');
    const key = accentsRequired ? name.slice(1) : name;
    const terms = orKeyItself(key, meaning);
    EXACT.set(key, terms);
    if (!accentsRequired && !UNACCENTED.has(fold(key))) UNACCENTED.set(fold(key), terms);
  }
}

/** Nghĩa của cụm từ, undefined nếu không có trong bảng. */
function lookup(phrase: string): SearchTerm[] | undefined {
  const lower = phrase.toLowerCase();
  return EXACT.get(lower) ?? (lower === fold(lower) ? UNACCENTED.get(lower) : undefined);
}

const prefixTerm = (token: string): SearchTerm => [{ field: 'NAME_PREFIX', text: token }];

/**
 * Đổi các từ của từ khóa (theo thứ tự gõ) thành điều kiện để tìm: đọc từ trái sang phải, ưu tiên cụm
 * dài nhất có trong bảng; từ không có trong bảng thì khớp đầu từ của tên. Từ khóa chỉ gồm từ bị bỏ
 * qua thì giữ nguyên các từ đó.
 */
export function translate(tokens: string[]): SearchTerm[] {
  const terms: SearchTerm[] = [];
  let from = 0;
  while (from < tokens.length) {
    let length = Math.min(MAX_PHRASE_WORDS, tokens.length - from);
    let meaning: SearchTerm[] | undefined;
    for (; length > 0; length--) {
      meaning = lookup(tokens.slice(from, from + length).join(' '));
      if (meaning) break;
    }
    terms.push(...(meaning ?? [prefixTerm(tokens[from])]));
    from += Math.max(length, 1);
  }
  return terms.length > 0 ? terms : tokens.map(prefixTerm);
}
