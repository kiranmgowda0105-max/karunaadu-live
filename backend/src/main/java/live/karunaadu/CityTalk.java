package live.karunaadu;

import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import jakarta.annotation.PreDestroy;

/**
 * Carries what one person says to the person they are talking to: checked, then translated.
 * Each part is sent as soon as it is ready. Nothing is saved.
 */
@Component
public class CityTalk {

	private static final Logger log = LoggerFactory.getLogger(CityTalk.class);

	private final City city;
	private final VoiceTranslator translator;
	private final TextSafety safety;
	private final VoiceLimiter limiter;

	// Translating takes seconds, so each message gets its own light thread.
	private final ExecutorService background = Executors.newVirtualThreadPerTaskExecutor();

	public CityTalk(City city, VoiceTranslator translator, TextSafety safety, VoiceLimiter limiter) {
		this.city = city;
		this.translator = translator;
		this.safety = safety;
		this.limiter = limiter;
	}

	@PreDestroy
	void stop() {
		background.shutdownNow();
	}

	void voice(Player from, byte[] bytes) {
		start(from, limiter, true, (to, translate) -> passOnVoice(from, to, AudioClip.fromBrowser(bytes)));
	}

	void text(Player from, String text) {
		if (safety.isAbusive(text)) {
			fail(from, "That message was not delivered because it may be abusive.");
			return;
		}
		// When the limit is used up, typed words still arrive, only without a translation.
		start(from, limiter, false, (to, translate) -> passOnText(from, to, text, translate));
	}

	interface Work {
		void run(Player to, boolean translate);
	}

	/** Checks that this message may be sent, then does the slow work on another thread. LessonTalk uses it too. */
	void start(Player from, VoiceLimiter limiter, boolean needsSarvam, Work work) {
		Player to = city.partnerOf(from);
		if (to == null) {
			fail(from, "Connect with someone first.");
			return;
		}
		// One message at a time. compareAndSet checks and sets the flag in a single step.
		if (!from.translating.compareAndSet(false, true)) {
			city.tell(from, Map.of("type", "error", "message", "Your last message is still being translated."));
			return;
		}
		boolean allowed = true;
		try {
			limiter.use(from.device);
		}
		catch (VoiceException e) {
			allowed = false;
			if (needsSarvam) {
				from.translating.set(false);
				fail(from, e.getMessage());
				return;
			}
		}
		boolean translate = allowed;
		city.tell(to, Map.of("type", "translating"));
		background.execute(() -> run(from, to, work, translate));
	}

	private void run(Player from, Player to, Work work, boolean translate) {
		String problem = null;
		try {
			work.run(to, translate);
		}
		catch (VoiceException e) {
			problem = e.getMessage();
		}
		catch (RuntimeException e) {
			log.error("A message failed", e);
			problem = "Something went wrong. Please try again.";
		}
		// Allow the next message before telling the player, so a quick reply is not refused.
		from.translating.set(false);
		city.tell(to, Map.of("type", "idle"));
		if (problem == null) {
			city.tell(from, Map.of("type", "done"));
		}
		else {
			fail(from, problem);
		}
	}

	private void passOnVoice(Player from, Player to, AudioClip realVoice) {
		// Someone may change their language while we work, so remember both from the start.
		String mine = from.language;
		String theirs = to.language;
		String original = translator.understand(realVoice, mine);
		String id = sendLine(from, to, original, realVoice);
		if (mine.equals(theirs)) {
			return;
		}
		String translated = sendTranslation(from, to, id, original, mine, theirs);
		AudioClip spoken = translator.speak(translated, theirs);
		city.sendInTalk(from, to, to, Map.of("type", "line-spoken", "line", id, "voice", dataUrl(spoken)));
	}

	private void passOnText(Player from, Player to, String text, boolean translate) {
		String mine = from.language;
		String theirs = to.language;
		String id = sendLine(from, to, text, null);
		if (translate && !mine.equals(theirs)) {
			sendTranslation(from, to, id, text, mine, theirs);
		}
	}

	/** What was really said. The id ties the later parts to this line. */
	private String sendLine(Player from, Player to, String original, AudioClip realVoice) {
		String id = UUID.randomUUID().toString();
		Map<String, Object> line = new HashMap<>(
				Map.of("type", "line", "line", id, "by", from.id, "language", from.language, "original", original));
		city.sendInTalk(from, to, from, line);
		if (realVoice != null) {
			line.put("voice", dataUrl(realVoice));
		}
		city.sendInTalk(from, to, to, line);
		return id;
	}

	private String sendTranslation(Player from, Player to, String id, String original, String mine,
			String theirs) {
		String translated = translator.translate(original, mine, theirs);
		Map<String, Object> message = Map.of("type", "line-translated", "line", id, "translated", translated);
		city.sendInTalk(from, to, to, message);
		city.sendInTalk(from, to, from, message);
		return translated;
	}

	void fail(Player player, String message) {
		city.tell(player, Map.of("type", "failed", "message", message));
	}

	/** Packs audio into text that a browser can play directly. */
	static String dataUrl(AudioClip clip) {
		return "data:" + clip.mimeType() + ";base64," + Base64.getEncoder().encodeToString(clip.bytes());
	}
}
