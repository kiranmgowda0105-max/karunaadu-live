package live.karunaadu;

import java.io.IOException;
import java.io.InputStream;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/** The web addresses of "say it without help". It checks what the page sends, then calls Recall. */
@RestController
class RecallController {

	/** The signed card of the browser, or null. line is the phrase to say. */
	record Card(String card, String line) {
	}

	private final Recall recall;

	RecallController(Recall recall) {
		this.recall = recall;
	}

	@PostMapping("/api/recall/points")
	Map<String, Integer> points(@RequestBody Card in) {
		return Map.of("points", recall.points(in.card()));
	}

	@PostMapping("/api/recall")
	Map<String, String> start(@RequestHeader("X-Device") String device, @RequestBody Card in) {
		return Map.of("id", recall.start(AiTalkController.checkDevice(device), in.line() == null ? "" : in.line(), in.card()));
	}

	@PostMapping("/api/recall/{id}/help")
	Map<String, Boolean> help(@PathVariable String id, @RequestHeader("X-Device") String device) {
		recall.help(id, AiTalkController.checkDevice(device));
		return Map.of("helped", true);
	}

	@PostMapping(path = "/api/recall/{id}/voice", consumes = MediaType.APPLICATION_OCTET_STREAM_VALUE)
	Recall.Answer voice(@PathVariable String id, @RequestHeader("X-Device") String device, InputStream body)
			throws IOException {
		return recall.hear(id, AiTalkController.checkDevice(device), AiTalkController.readClip(body));
	}

	@ExceptionHandler
	ResponseEntity<Map<String, String>> problem(VoiceException e) {
		return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
	}
}
