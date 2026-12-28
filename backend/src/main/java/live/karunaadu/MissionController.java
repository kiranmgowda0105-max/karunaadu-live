package live.karunaadu;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Map;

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

/** The web addresses of the missions. It checks what the page sends, then calls Missions. */
@RestController
class MissionController {

	/** ways is used only by the mission where you follow a direction. card holds the scores so far, or is null. */
	record Start(List<String> ways, String card) {
	}

	/** Text the player typed, the phrase they picked, or the way they walked. */
	record Words(String text) {
	}

	private final Missions missions;

	MissionController(Missions missions) {
		this.missions = missions;
	}

	@GetMapping("/api/missions")
	JsonNode all() {
		return missions.all();
	}

	/** The page keeps the card but trusts only the points that the server reads from it. */
	@PostMapping("/api/missions/scores")
	Map<String, Integer> scores(@RequestBody Words card) {
		return missions.best(card.text());
	}

	@PostMapping("/api/missions/{id}/runs")
	Missions.Started start(@PathVariable String id, @RequestHeader("X-Device") String device, @RequestBody Start in) {
		return missions.start(AiTalkController.checkDevice(device), id, in.ways(), in.card());
	}

	@PostMapping(path = "/api/mission-runs/{run}/voice", consumes = MediaType.APPLICATION_OCTET_STREAM_VALUE)
	Missions.Answer voice(@PathVariable String run, @RequestHeader("X-Device") String device, InputStream body)
			throws IOException {
		return missions.hear(run, AiTalkController.checkDevice(device), AiTalkController.readClip(body));
	}

	@PostMapping("/api/mission-runs/{run}/text")
	Missions.Answer text(@PathVariable String run, @RequestHeader("X-Device") String device, @RequestBody Words words) {
		return missions.read(run, AiTalkController.checkDevice(device), AiTalkController.checkText(words.text()));
	}

	@PostMapping("/api/mission-runs/{run}/pick")
	Missions.Answer pick(@PathVariable String run, @RequestHeader("X-Device") String device, @RequestBody Words line) {
		return missions.pick(run, AiTalkController.checkDevice(device), line.text());
	}

	@PostMapping("/api/mission-runs/{run}/way")
	Missions.Answer way(@PathVariable String run, @RequestHeader("X-Device") String device, @RequestBody Words way) {
		return missions.walk(run, AiTalkController.checkDevice(device), way.text());
	}

	@ExceptionHandler
	ResponseEntity<Map<String, String>> problem(VoiceException e) {
		return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
	}
}
