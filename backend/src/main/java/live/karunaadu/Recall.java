package live.karunaadu;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/**
 * "Say it without help": the page shows only the meaning, and the player says the Kannada.
 * A phrase brings points once, and only when the player did not ask to see it first.
 * Speech-to-text writes down the words, PhraseMatch compares them, and this class counts. No AI decides about points.
 */
@Component
class Recall {

	/** earned is 0 when it was wrong, helped, or already counted before. points is everything on the card. */
	record Answer(String result, String heard, int earned, boolean helped, int points, String card) {
	}

	private static class Try {
		final String device;
		final String line;
		final Map<String, Integer> said;
		final Instant started = Instant.now();
		boolean helped;

		Try(String device, String line, Map<String, Integer> said) {
			this.device = device;
			this.line = line;
			this.said = said;
		}
	}

	private static final Logger log = LoggerFactory.getLogger(Recall.class);
	static final int POINTS = 20;
	private static final int MOST_TRIES = 2000;
	private static final Duration FORGET_AFTER = Duration.ofMinutes(20);

	private final KannadaLines lines;
	private final SarvamClient sarvam;
	private final TextSafety safety;
	private final ScoreCard cards;
	private final VoiceLimiter limiter;
	private final Map<String, Try> tries = new ConcurrentHashMap<>();

	Recall(KannadaLines lines, SarvamClient sarvam, TextSafety safety, ScoreCard cards,
			@Value("${recall.limit.per-day:200}") int perDay,
			@Value("${recall.limit.per-player-per-day:60}") int perPlayerPerDay) {
		this.lines = lines;
		this.sarvam = sarvam;
		this.safety = safety;
		this.cards = cards;
		this.limiter = new VoiceLimiter(15, 40, perDay, perPlayerPerDay);
	}

	int points(String card) {
		return total(cards.read(card));
	}

	/** Starts a try. A player has only one at a time. */
	String start(String device, String line, String card) {
		if (lines.text(line).isBlank()) {
			throw new VoiceException("That phrase does not exist.");
		}
		Instant old = Instant.now().minus(FORGET_AFTER);
		tries.values().removeIf(each -> each.started.isBefore(old) || each.device.equals(device));
		if (tries.size() >= MOST_TRIES) {
			throw new VoiceException("Too many people are playing right now. Try again in a moment.");
		}
		String id = UUID.randomUUID().toString();
		tries.put(id, new Try(device, line, cards.read(card)));
		return id;
	}

	/** The player wants to see the phrase. They may still say it, but it brings no points now. */
	void help(String id, String device) {
		Try now = find(id, device);
		synchronized (now) {
			now.helped = true;
		}
	}

	Answer hear(String id, String device, AudioClip clip) {
		Try now = find(id, device);
		limiter.use(device);
		long start = System.nanoTime();
		String heard = sarvam.transcribe(clip, Languages.KANNADA);
		log.info("recall speech-to-text took {} ms", (System.nanoTime() - start) / 1_000_000);
		if (heard.isBlank()) {
			throw new VoiceException("I couldn't hear any words. Hold the button while you speak.");
		}
		if (safety.isAbusive(heard)) {
			throw new VoiceException("Please use kind words.");
		}
		JsonNode line = lines.all().path("lines").path(now.line);
		double alike = PhraseMatch.compare(heard, line.path("kannada").asString(), line.path("say").asString());
		synchronized (now) {
			if (alike < PhraseMatch.RIGHT) {
				return new Answer(alike >= PhraseMatch.CLOSE ? "close" : "wrong", heard, 0, now.helped, total(now.said), null);
			}
			boolean isNew = !now.helped && !now.said.containsKey(now.line);
			if (isNew) {
				now.said.put(now.line, POINTS);
			}
			return new Answer("right", heard, isNew ? POINTS : 0, now.helped, total(now.said), isNew ? cards.write(now.said) : null);
		}
	}

	private Try find(String id, String device) {
		Try now = tries.get(id);
		if (now == null || !now.device.equals(device)) {
			throw new VoiceException("Please open the phrase once more.");
		}
		return now;
	}

	private static int total(Map<String, Integer> said) {
		return said.values().stream().mapToInt(Integer::intValue).sum();
	}
}
