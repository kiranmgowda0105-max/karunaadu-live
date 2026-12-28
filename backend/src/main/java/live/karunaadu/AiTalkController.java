package live.karunaadu;

import java.io.IOException;
import java.io.InputStream;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import tools.jackson.databind.JsonNode;

/** The web addresses for talking with AI people. It checks what the page sends, then calls AiTalk. */
@RestController
public class AiTalkController {

	record Start(String device, String language, String situation, String name, String job, boolean woman) {
	}

	record Words(String text) {
	}

	private static final int MAX_CLIP = 1_000_000;
	private static final int MAX_TEXT = 300;

	private final AiTalk talk;

	public AiTalkController(AiTalk talk) {
		this.talk = talk;
	}

	@GetMapping("/api/situations")
	JsonNode situations() {
		return talk.situations();
	}

	@PostMapping("/api/ai-talks")
	AiTalk.Opening start(@RequestBody Start in) {
		// The name and job become part of the AI's instructions, so only plain letters are allowed.
		if (!Languages.has(in.language()) || in.situation() == null || !isPlain(in.name())
				|| !isPlain(in.job())) {
			throw new VoiceException("Please reload the page.");
		}
		return talk.start(checkDevice(in.device()), in.language(), in.situation(), in.name(), in.job(), in.woman());
	}

	@PostMapping(path = "/api/ai-talks/{id}/text")
	AiTalk.Reply text(@PathVariable String id, @RequestHeader("X-Device") String device, @RequestBody Words words) {
		return talk.read(id, checkDevice(device), checkText(words.text()));
	}

	@PostMapping(path = "/api/ai-talks/{id}/voice", consumes = MediaType.APPLICATION_OCTET_STREAM_VALUE)
	AiTalk.Reply voice(@PathVariable String id, @RequestHeader("X-Device") String device, InputStream body)
			throws IOException {
		return talk.hear(id, checkDevice(device), readClip(body));
	}

	@GetMapping("/api/ai-talks/{id}/voice/{number}")
	ResponseEntity<byte[]> spoken(@PathVariable String id, @PathVariable int number) {
		AudioClip clip = talk.voice(id, number);
		return clip == null ? ResponseEntity.notFound().build()
				: ResponseEntity.ok().contentType(MediaType.parseMediaType(clip.mimeType()))
					.cacheControl(CacheControl.noStore()).body(clip.bytes());
	}

	@ExceptionHandler
	ResponseEntity<Map<String, String>> problem(VoiceException e) {
		return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
	}

	private static boolean isPlain(String text) {
		return text != null && text.matches("[A-Za-z ]{1,30}");
	}

	// The missions use the three checks below too.

	static AudioClip readClip(InputStream body) throws IOException {
		byte[] bytes = body.readNBytes(MAX_CLIP + 1);
		if (bytes.length > MAX_CLIP) {
			throw new VoiceException("That recording is too long.");
		}
		return AudioClip.fromBrowser(bytes);
	}

	static String checkText(String words) {
		String text = words == null ? "" : words.strip();
		if (text.isEmpty() || text.length() > MAX_TEXT) {
			throw new VoiceException("Messages must be 1-" + MAX_TEXT + " characters.");
		}
		return text;
	}

	static String checkDevice(String device) {
		if (device == null || !device.matches("[A-Za-z0-9-]{16,64}")) {
			throw new VoiceException("Please reload the page.");
		}
		return device;
	}
}
