package live.karunaadu;

import java.io.IOException;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The fixed Kannada lines that the AI people of the city say, from kannada-lines.json.
 * The voice of a line is made by Sarvam the first time someone listens, then kept in memory.
 * So each line costs credit once, however many players hear it. No player's voice is involved.
 */
@RestController
public class KannadaLines {

	private static final Logger log = LoggerFactory.getLogger(KannadaLines.class);
	private static final long REST_AFTER_FAILURE_NS = Duration.ofMinutes(1).toNanos();

	private final JsonNode file;
	private final SarvamClient sarvam;
	private final Map<String, AudioClip> voices = new ConcurrentHashMap<>();
	private volatile Long failedAt;

	public KannadaLines(JsonMapper json, SarvamClient sarvam) throws IOException {
		try (var in = new ClassPathResource("kannada-lines.json").getInputStream()) {
			this.file = json.readTree(in);
		}
		this.sarvam = sarvam;
	}

	@GetMapping("/api/lines")
	public JsonNode all() {
		return file;
	}

	@GetMapping("/api/lines/{id}/voice")
	public ResponseEntity<byte[]> voice(@PathVariable String id) {
		JsonNode line = file.path("lines").path(id);
		// Only our own lines can be spoken. Nobody can make us pay for other text.
		if (line.isMissingNode()) {
			return ResponseEntity.notFound().build();
		}
		// After a failure, wait a minute instead of asking Sarvam again and again.
		Long failed = failedAt;
		if (!voices.containsKey(id) && failed != null && System.nanoTime() - failed < REST_AFTER_FAILURE_NS) {
			return ResponseEntity.status(503).build();
		}
		try {
			// If two players ask at the same moment, the second one waits for the first one's voice.
			AudioClip clip = voices.computeIfAbsent(id, key -> sarvam.speak(line.path("kannada").asString(), "kn-IN"));
			return ResponseEntity.ok()
					.contentType(MediaType.parseMediaType(clip.mimeType()))
					.cacheControl(CacheControl.maxAge(Duration.ofDays(1)))
					.body(clip.bytes());
		}
		catch (VoiceException e) {
			failedAt = System.nanoTime();
			log.warn("No voice for line {}", id);
			return ResponseEntity.status(503).build();
		}
	}
}
