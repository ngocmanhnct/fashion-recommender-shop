package com.manhdn.fashionshop.repository;

import com.manhdn.fashionshop.entity.ProductVariant;
import com.manhdn.fashionshop.repository.SearchTerm.Field;
import com.manhdn.fashionshop.repository.SearchTerm.Match;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Stream;

/**
 * Bảng từ đồng nghĩa của ô tìm kiếm (US-02): đổi cách gọi hằng ngày của khách sang chữ có trong dữ
 * liệu. Danh mục của cửa hàng đặt tên tiếng Việt ("Nón nam", "Kính mát") còn tên, mô tả sản phẩm
 * H&amp;M là tiếng Anh, nên không có bảng này thì "mũ nam", "kính râm", "quần jean nam" không ra
 * sản phẩm nào.
 *
 * <p>Từ khóa được đọc từ trái sang phải, ưu tiên cụm dài nhất có trong bảng. Từ không có trong bảng
 * giữ cách khớp cũ (đầu một từ của tên sản phẩm, danh mục, thương hiệu).
 */
final class SearchDictionary {

  /** Số từ nhiều nhất của một cụm trong bảng. */
  private static final int MAX_PHRASE_WORDS = 4;

  /**
   * Mỗi dòng: các cách gọi, cách nhau bằng dấu phẩy, rồi {@code =} và nghĩa. Nghĩa gồm các điều
   * kiện nối bằng {@code &} (phải khớp đủ), mỗi điều kiện gồm các cách khớp nối bằng {@code |}:
   *
   * <ul>
   *   <li>{@code chữ}: nguyên từ trong tên sản phẩm, danh mục, thương hiệu;
   *   <li>{@code chữ*}: đầu một từ trong tên sản phẩm, danh mục, thương hiệu;
   *   <li>{@code ~chữ}: đầu một từ trong mô tả;
   *   <li>{@code #chữ}: màu bắt đầu bằng chữ này;
   *   <li>{@code ?}: danh mục dùng chung cho nam và nữ;
   *   <li>nghĩa rỗng: bỏ qua cụm này khi tìm (cửa hàng không có dữ liệu để lọc theo nó).
   * </ul>
   *
   * <p>Khách gõ không dấu vẫn khớp, trừ cách gọi có {@code !} ở đầu: bỏ dấu là trùng từ khác ("đỏ"
   * và "đồ", "đậm" và "đầm") nên chỉ hiểu khi gõ đủ dấu.
   */
  private static final String ENTRIES =
      """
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
      """;

  /** Cách gọi gõ đủ dấu → các điều kiện. */
  private static final Map<String, List<SearchTerm>> EXACT = new HashMap<>();

  /** Cách gọi đã bỏ dấu → các điều kiện, dùng khi khách gõ không dấu. */
  private static final Map<String, List<SearchTerm>> UNACCENTED = new HashMap<>();

  static {
    ENTRIES.lines().filter(line -> !line.isBlank()).forEach(SearchDictionary::addEntry);
  }

  private SearchDictionary() {}

  /**
   * Đổi các từ của từ khóa thành các điều kiện để tìm.
   *
   * @param tokens các từ theo thứ tự gõ, xem {@link ProductSpecifications#tokenize}
   * @return các điều kiện; rỗng chỉ khi không có từ nào. Từ khóa chỉ gồm từ bị bỏ qua thì giữ
   *     nguyên các từ đó
   */
  static List<SearchTerm> translate(List<String> tokens) {
    List<SearchTerm> terms = new ArrayList<>();
    int from = 0;
    while (from < tokens.size()) {
      int length = Math.min(MAX_PHRASE_WORDS, tokens.size() - from);
      List<SearchTerm> meaning = null;
      while (length > 0 && meaning == null) {
        meaning = lookup(String.join(" ", tokens.subList(from, from + length)));
        if (meaning == null) {
          length--;
        }
      }
      if (meaning == null) {
        terms.add(SearchTerm.of(Field.NAME_PREFIX, tokens.get(from)));
        from++;
      } else {
        terms.addAll(meaning);
        from += length;
      }
    }
    if (terms.isEmpty()) {
      return tokens.stream().map(token -> SearchTerm.of(Field.NAME_PREFIX, token)).toList();
    }
    return terms;
  }

  /** Nghĩa của cụm từ, null nếu không có trong bảng. */
  private static List<SearchTerm> lookup(String phrase) {
    String lower = phrase.toLowerCase(Locale.ROOT);
    List<SearchTerm> meaning = EXACT.get(lower);
    boolean typedWithoutAccents = lower.equals(ProductVariant.optionKey(lower));
    return meaning == null && typedWithoutAccents ? UNACCENTED.get(lower) : meaning;
  }

  private static void addEntry(String line) {
    String[] sides = line.split("=", 2);
    List<SearchTerm> meaning =
        split(sides[1], "&")
            .map(term -> new SearchTerm(split(term, "\\|").map(SearchDictionary::match).toList()))
            .toList();
    split(sides[0], ",")
        .forEach(name -> {
          boolean accentsRequired = name.startsWith("!");
          String key = accentsRequired ? name.substring(1) : name;
          List<SearchTerm> terms = orKeyItself(key, meaning);
          EXACT.put(key, terms);
          if (!accentsRequired) {
            UNACCENTED.putIfAbsent(ProductVariant.optionKey(key), terms);
          }
        });
  }

  /** Nghĩa chỉ có 1 điều kiện thì sản phẩm có sẵn chính cách gọi đó trong tên cũng khớp. */
  private static List<SearchTerm> orKeyItself(String key, List<SearchTerm> meaning) {
    if (meaning.size() != 1) {
      return meaning;
    }
    List<Match> alternatives = new ArrayList<>(meaning.getFirst().alternatives());
    alternatives.add(new Match(Field.NAME_WORD, key));
    return List.of(new SearchTerm(alternatives.stream().distinct().toList()));
  }

  private static Stream<String> split(String text, String separator) {
    return Arrays.stream(text.split(separator)).map(String::trim).filter(s -> !s.isEmpty());
  }

  private static Match match(String text) {
    if ("?".equals(text)) {
      return new Match(Field.UNISEX_CATEGORY, "");
    }
    return switch (text.charAt(0)) {
      case '~' -> new Match(Field.DESCRIPTION, text.substring(1));
      case '#' -> new Match(Field.COLOR, text.substring(1));
      default ->
          text.endsWith("*")
              ? new Match(Field.NAME_PREFIX, text.substring(0, text.length() - 1))
              : new Match(Field.NAME_WORD, text);
    };
  }
}
