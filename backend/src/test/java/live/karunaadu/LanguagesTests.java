package live.karunaadu;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Set;
import java.util.TreeSet;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class LanguagesTests {

	private static JsonNode file(String name) throws Exception {
		try (var in = new ClassPathResource(name).getInputStream()) {
			return JsonMapper.builder().build().readTree(in);
		}
	}

	private static Set<String> ids(JsonNode node) {
		return new TreeSet<>(node.propertyNames());
	}

	@Test
	void everyLanguageIsComplete() {
		assertThat(Languages.all()).hasSizeGreaterThanOrEqualTo(11);
		for (var language : Languages.all()) {
			assertThat(language.code()).matches("[a-z]{2}-IN");
			assertThat(language.name()).isNotBlank();
			assertThat(language.english()).isNotBlank();
			assertThat(language.speaker()).isNotBlank();
			// Kannada speakers get their meanings in English, so Kannada needs no example.
			if (!language.code().equals(Languages.KANNADA)) {
				assertThat(language.example()).hasSize(2);
			}
		}
	}

	/** A line, talk or mission added later must get its translations too. */
	@Test
	void everyTranslationHasAllMeanings() throws Exception {
		Set<String> lines = ids(file("kannada-lines.json").path("lines"));
		// The street slang came later. Its meanings are in English until someone translates them.
		Set<String> older = new HashSet<>(lines);
		older.removeIf(id -> id.matches("(driver|slang|cricket|wedding|fight|tea|cow)-.*"));
		Set<String> situations = ids(file("situations.json"));
		Set<String> missions = ids(file("missions.json"));
		for (var language : Languages.all()) {
			JsonNode texts = Languages.texts(language.code());
			if (language.code().equals(Languages.ENGLISH)) {
				continue;
			}
			if (!language.code().equals(Languages.KANNADA)) {
				assertThat(lines).as(language.code()).containsAll(ids(texts.path("lines")));
				assertThat(ids(texts.path("lines"))).as(language.code()).containsAll(older);
			}
			assertThat(ids(texts.path("situations"))).as(language.code()).isEqualTo(situations);
			assertThat(ids(texts.path("missions"))).as(language.code()).isEqualTo(missions);
		}
	}

	@Test
	void aMissingMeaningIsInEnglish() {
		assertThat(Languages.meaning("ta-IN", "thanks", "Thank you")).isEqualTo("நன்றி");
		assertThat(Languages.meaning("en-IN", "thanks", "Thank you")).isEqualTo("Thank you");
		assertThat(Languages.meaning("ta-IN", "not-there", "Something")).isEqualTo("Something");
	}

	@Test
	void unknownLanguagesOpenNoFiles() {
		assertThat(Languages.has("xx-IN")).isFalse();
		assertThat(Languages.has(null)).isFalse();
		assertThat(Languages.texts("../application").isEmpty()).isTrue();
	}
}
