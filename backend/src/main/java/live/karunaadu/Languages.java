package live.karunaadu;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.core.io.ClassPathResource;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The languages of the game, from languages.json. That file is the only place where they are listed.
 * To add one, add a line there. Its texts can follow later in texts/CODE.json: until then they are in English.
 * Only languages that Sarvam can hear, translate and speak belong in the list.
 */
final class Languages {

	static final String KANNADA = "kn-IN";
	static final String ENGLISH = "en-IN";

	/** speaker is the Sarvam voice. example shows the AI how its answers should look in this language. */
	record Language(String code, String name, String english, String speaker, List<String> example) {
	}

	private static final JsonMapper JSON = JsonMapper.builder().build();
	private static final Map<String, Language> ALL = load();
	private static final Map<String, JsonNode> TEXTS = new ConcurrentHashMap<>();

	private Languages() {
	}

	static List<Language> all() {
		return List.copyOf(ALL.values());
	}

	static boolean has(String code) {
		return code != null && ALL.containsKey(code);
	}

	static Language get(String code) {
		return ALL.get(code);
	}

	/** The menus and meanings in this language. Empty if nobody has translated them yet. */
	static JsonNode texts(String code) {
		return TEXTS.computeIfAbsent(code, key -> {
			ClassPathResource file = new ClassPathResource("texts/" + key + ".json");
			return has(key) && file.exists() ? read(file) : JSON.createObjectNode();
		});
	}

	/** What a Kannada line means in this language, or the English meaning. */
	static String meaning(String code, String line, String english) {
		return texts(code).path("lines").path(line).asString(english);
	}

	private static Map<String, Language> load() {
		Map<String, Language> found = new LinkedHashMap<>();
		List<Language> list = JSON.convertValue(read(new ClassPathResource("languages.json")), new TypeReference<>() {
		});
		list.forEach(language -> found.put(language.code(), language));
		return found;
	}

	private static JsonNode read(ClassPathResource file) {
		try (var in = file.getInputStream()) {
			return JSON.readTree(in);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}
}
