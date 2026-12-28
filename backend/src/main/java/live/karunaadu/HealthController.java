package live.karunaadu;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Lets the page check that the backend is up. Never returns the key itself. */
@RestController
public class HealthController {

	public record Health(String status, boolean sarvamKeyLoaded) {
	}

	private final boolean sarvamKeyLoaded;

	public HealthController(@Value("${SARVAM_API_KEY:}") String sarvamKey) {
		this.sarvamKeyLoaded = !sarvamKey.isBlank();
	}

	/** For UptimeRobot, which keeps the free server awake. It touches nothing else: no Sarvam and no files. */
	@GetMapping(path = "/health", produces = "text/plain")
	public String ok() {
		return "ok";
	}

	@GetMapping("/api/health")
	public Health health() {
		return new Health("ok", sarvamKeyLoaded);
	}
}
