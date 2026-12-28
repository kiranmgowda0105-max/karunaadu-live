package live.karunaadu;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import tools.jackson.databind.JsonNode;

/** Tells the page which languages there are, and gives it the menus and meanings of one of them. */
@RestController
class LanguageController {

	record Choice(String code, String name, String english) {
	}

	@GetMapping("/api/languages")
	List<Choice> languages() {
		return Languages.all().stream().map(one -> new Choice(one.code(), one.name(), one.english())).toList();
	}

	@GetMapping("/api/texts/{code}")
	ResponseEntity<JsonNode> texts(@PathVariable String code) {
		return Languages.has(code) ? ResponseEntity.ok(Languages.texts(code)) : ResponseEntity.notFound().build();
	}
}
