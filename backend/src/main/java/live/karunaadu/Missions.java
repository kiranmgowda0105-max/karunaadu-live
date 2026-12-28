package live.karunaadu;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Runs the missions of missions.json. In each step a person of the city says one Kannada line, and the player
 * answers with another. The server decides if the answer was right, how many points it gives and which way to go.
 *
 * Only listening to the player costs credit. All the lines are prepared ones.
 */
@Service
public class Missions {

	/**
	 * What the page shows. hear and say are ids from kannada-lines.json. choices are for players who can't speak now.
	 * When say is null, the player must follow the way in hear, or the mission is done.
	 */
	record Step(int number, int of, String hear, String say, List<String> choices, int points, boolean follow,
			boolean done) {
	}

	record Started(String run, Step step) {
	}

	/** result is right, close or wrong. card and best are set when the mission is done. */
	record Answer(String result, String heard, int gained, Step step, String card, Map<String, Integer> best) {
	}

	/** One player doing one mission. Only their own device may continue it. */
	private static class Run {
		final String device;
		final String mission;
		final JsonNode steps;
		final String end;
		/** For missions where the player follows a direction. Chosen at the start, but told only at the end. */
		final String way;
		final Map<String, Integer> best;
		volatile Instant used = Instant.now();
		int number;
		int tries;
		int points;
		boolean done;
		List<String> choices = List.of();

		Run(String device, String mission, JsonNode scene, String way, Map<String, Integer> best) {
			this.device = device;
			this.mission = mission;
			this.steps = scene.path("steps");
			this.end = scene.path("end").asString(null);
			this.way = way;
			this.best = best;
		}
	}

	private static final Logger log = LoggerFactory.getLogger(Missions.class);
	private static final Duration FORGET_AFTER = Duration.ofMinutes(30);
	private static final int MAX_RUNS = 1000;

	private static final int SPOKEN = 30;
	private static final int SPOKEN_LATER = 20;
	private static final int TYPED = 15;
	private static final int PICKED = 10;
	private static final int LATE = 5;

	private final JsonNode missions;
	private final KannadaLines lines;
	private final SarvamClient sarvam;
	private final TextSafety safety;
	private final ScoreCard cards;
	private final VoiceLimiter limiter;
	private final Map<String, Run> runs = new ConcurrentHashMap<>();

	Missions(JsonMapper json, KannadaLines lines, SarvamClient sarvam, TextSafety safety, ScoreCard cards,
			@Value("${practise.limit.per-day:300}") int perDay,
			@Value("${practise.limit.per-player-per-day:80}") int perPlayerPerDay) throws IOException {
		try (var in = new ClassPathResource("missions.json").getInputStream()) {
			this.missions = json.readTree(in);
		}
		this.lines = lines;
		this.sarvam = sarvam;
		this.safety = safety;
		this.cards = cards;
		// Listening alone costs about a tenth of a full translation, so missions have their own, higher limit.
		this.limiter = new VoiceLimiter(15, 40, perDay, perPlayerPerDay);
	}

	JsonNode all() {
		return missions;
	}

	Map<String, Integer> best(String card) {
		return cards.read(card);
	}

	/** ways are the directions that exist at the corner where the player is. */
	Started start(String device, String mission, List<String> ways, String card) {
		JsonNode scene = missions.path(mission);
		if (scene.isMissingNode()) {
			throw new VoiceException("That mission does not exist.");
		}
		Instant old = Instant.now().minus(FORGET_AFTER);
		runs.values().removeIf(run -> run.used.isBefore(old) || run.device.equals(device));
		if (runs.size() >= MAX_RUNS) {
			throw new VoiceException("Too many people are playing right now. Try again in a moment.");
		}
		String way = null;
		if (scene.has("follow")) {
			List<String> possible = new ArrayList<>();
			scene.path("follow").forEach(each -> possible.add(each.asString()));
			if (ways != null) {
				possible.retainAll(ways);
			}
			if (possible.isEmpty()) {
				throw new VoiceException("Please choose another place for this mission.");
			}
			Collections.shuffle(possible);
			way = possible.getFirst();
		}
		Run run = new Run(device, mission, scene, way, cards.read(card));
		String id = UUID.randomUUID().toString();
		runs.put(id, run);
		synchronized (run) {
			mixChoices(run);
			return new Started(id, step(run));
		}
	}

	Answer hear(String id, String device, AudioClip clip) {
		Run run = find(id, device);
		int asked = numberOf(run);
		limiter.use(device);
		long start = System.nanoTime();
		String heard = sarvam.transcribe(clip, Languages.KANNADA);
		log.info("mission speech-to-text took {} ms", (System.nanoTime() - start) / 1_000_000);
		if (heard.isBlank()) {
			throw new VoiceException("I couldn't hear any words. Hold the button while you speak.");
		}
		return check(run, asked, heard, true);
	}

	Answer read(String id, String device, String text) {
		Run run = find(id, device);
		int asked = numberOf(run);
		return check(run, asked, text, false);
	}

	/** Remembers which step the clip was for, because listening takes a moment. */
	private static int numberOf(Run run) {
		synchronized (run) {
			return run.number;
		}
	}

	private Answer check(Run run, int asked, String words, boolean spoken) {
		if (safety.isAbusive(words)) {
			throw new VoiceException("Please use kind words.");
		}
		synchronized (run) {
			// A second clip for a step that is already finished.
			if (run.number != asked) {
				return new Answer("wrong", null, 0, step(run), null, null);
			}
			JsonNode line = lines.all().path("lines").path(phrase(run));
			double alike = PhraseMatch.compare(words, line.path("kannada").asString(), line.path("say").asString());
			if (alike >= PhraseMatch.RIGHT) {
				return passed(run, words, spoken ? run.tries == 0 ? SPOKEN : SPOKEN_LATER : TYPED);
			}
			run.tries++;
			return new Answer(alike >= PhraseMatch.CLOSE ? "close" : "wrong", words, 0, step(run), null, null);
		}
	}

	/** Without a mic, or in a quiet place: choose the phrase with the right meaning. */
	Answer pick(String id, String device, String line) {
		Run run = find(id, device);
		synchronized (run) {
			if (phrase(run).equals(line)) {
				return passed(run, null, run.tries == 0 ? PICKED : LATE);
			}
			run.tries++;
			return new Answer("wrong", null, 0, step(run), null, null);
		}
	}

	/** The player reached one of the corners after listening to the directions. */
	Answer walk(String id, String device, String way) {
		Run run = find(id, device);
		synchronized (run) {
			if (run.way == null || run.number != run.steps.size() || run.done) {
				throw new VoiceException("Talk to the person first.");
			}
			if (run.way.equals(way)) {
				return passed(run, null, run.tries == 0 ? SPOKEN : PICKED);
			}
			run.tries++;
			return new Answer("wrong", null, 0, step(run), null, null);
		}
	}

	private Answer passed(Run run, String heard, int gained) {
		run.points += gained;
		run.number++;
		run.tries = 0;
		run.done = run.number == run.steps.size() + (run.way == null ? 0 : 1);
		mixChoices(run);
		if (!run.done) {
			return new Answer("right", heard, gained, step(run), null, null);
		}
		run.best.merge(run.mission, run.points, Math::max);
		return new Answer("right", heard, gained, step(run), cards.write(run.best), run.best);
	}

	private Step step(Run run) {
		int of = run.steps.size() + (run.way == null ? 0 : 1);
		int number = Math.min(run.number + 1, of);
		if (run.number < run.steps.size()) {
			JsonNode now = run.steps.path(run.number);
			return new Step(number, of, now.path("hear").asString(), now.path("say").asString(), run.choices, run.points,
					false, false);
		}
		return new Step(number, of, run.way == null ? run.end : run.way, null, List.of(), run.points, !run.done, run.done);
	}

	private static String phrase(Run run) {
		if (run.number >= run.steps.size()) {
			throw new VoiceException("There is nothing more to say here.");
		}
		return run.steps.path(run.number).path("say").asString();
	}

	/** The right phrase and two others of the same mission, in any order. */
	private static void mixChoices(Run run) {
		if (run.number >= run.steps.size()) {
			run.choices = List.of();
			return;
		}
		String right = phrase(run);
		List<String> others = new ArrayList<>();
		run.steps.forEach(step -> others.add(step.path("say").asString()));
		others.remove(right);
		Collections.shuffle(others);
		List<String> three = new ArrayList<>(others.subList(0, Math.min(2, others.size())));
		three.add(right);
		Collections.shuffle(three);
		run.choices = three;
	}

	private Run find(String id, String device) {
		Run run = runs.get(id);
		if (run == null || !run.device.equals(device)) {
			throw new VoiceException("This mission has ended. Start it again.");
		}
		run.used = Instant.now();
		return run;
	}
}
