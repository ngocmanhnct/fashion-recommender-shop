package com.manhdn.fashionshop.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.manhdn.fashionshop.repository.SearchTerm.Field;
import com.manhdn.fashionshop.repository.SearchTerm.Match;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Đổi cách gọi thông dụng của khách sang điều kiện tìm (US-02). */
class SearchDictionaryTest {

  private static List<SearchTerm> terms(String keyword) {
    return ProductSpecifications.searchTerms(keyword);
  }

  private static List<Match> matches(String keyword) {
    return terms(keyword).stream().flatMap(term -> term.alternatives().stream()).toList();
  }

  @Test
  void unknownWordsKeepWordStartMatching() {
    assertThat(terms("Giày vortan"))
        .containsExactly(
            SearchTerm.of(Field.NAME_PREFIX, "Giày"), SearchTerm.of(Field.NAME_PREFIX, "vortan"));
  }

  @Test
  void synonymsWorkWithOrWithoutAccents() {
    assertThat(terms("mũ")).hasSize(1).isEqualTo(terms("MU")).isEqualTo(terms("Mũ"));
    assertThat(matches("mũ"))
        .containsExactly(new Match(Field.NAME_WORD, "nón"), new Match(Field.NAME_WORD, "mũ"));
    assertThat(matches("kinh ram")).contains(new Match(Field.NAME_WORD, "kính mát"));
  }

  @Test
  void longestPhraseWins() {
    assertThat(matches("xanh navy"))
        .contains(new Match(Field.COLOR, "xanh navy"))
        .doesNotContain(new Match(Field.COLOR, "xanh"));
    assertThat(terms("quần bò nữ")).hasSize(3);
  }

  @Test
  void accentsAreRequiredWhenTheBareWordMeansSomethingElse() {
    assertThat(matches("đỏ")).contains(new Match(Field.COLOR, "đỏ"));
    assertThat(terms("do")).containsExactly(SearchTerm.of(Field.NAME_PREFIX, "do"));
    assertThat(terms("đồ")).containsExactly(SearchTerm.of(Field.NAME_PREFIX, "đồ"));
  }

  @Test
  void fillerWordsAreDroppedUnlessNothingElseIsLeft() {
    assertThat(terms("balo đi học")).containsExactly(SearchTerm.of(Field.NAME_PREFIX, "balo"));
    assertThat(terms("đi học"))
        .containsExactly(
            SearchTerm.of(Field.NAME_PREFIX, "đi"), SearchTerm.of(Field.NAME_PREFIX, "học"));
    assertThat(terms(" %_ ")).isEmpty();
    assertThat(terms(null)).isEmpty();
  }

  @Test
  void genderAlsoAcceptsCategoriesForEveryone() {
    assertThat(matches("nam"))
        .containsExactly(new Match(Field.NAME_WORD, "nam"), new Match(Field.UNISEX_CATEGORY, ""));
  }
}
