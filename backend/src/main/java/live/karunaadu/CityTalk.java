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
		start(from, true, (to, translate) -> passOnVoice(from, to, AudioClip.fromBrowser(bytes)));
	}

	void text(Player from, String text) {
		if (safety.isAbusive(text)) {
			fail(from, "That message was not delivered because it may be abusive.");
			return;
		}
		// When the limit is used up, typed words still arrive, only without a translation.
		start(from, false, (to, translate) -> passOnText(from, to, text, translate));
	}

	private interface Work {
		void run(Player to, boolean translate);
	}

	private void start(Player from, boolean needsSarvam, Work work) {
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
		String original = translator.understand(realVoice, from.language);
		String id = sendLine(from, to, original, realVoice);
		if (from.language.equals(to.language)) {
			return;
		}
		String translated = sendTranslation(from, to, id, original);
		AudioClip spoken = translator.speak(translated, to.language);
		city.sendInTalk(from, to, to, Map.of("type", "line-spoken", "line", id, "voice", dataUrl(spoken)));
	}

	private void passOnText(Player from, Player to, String text, boolean translate) {
		String id = sendLine(from, to, text, null);
		if (translate && !from.language.equals(to.language)) {
			sendTranslation(from, to, id, text);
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

	private String sendTranslation(Player from, Player to, String id, String original) {
		String translated = translator.translate(original, from.language, to.language);
		Map<String, Object> message = Map.of("type", "line-translated", "line", id, "translated", translated);
		city.sendInTalk(from, to, to, message);
		city.sendInTalk(from, to, from, message);
		return translated;
	}

	private void fail(Player player, String message) {
		city.tell(player, Map.of("type", "failed", "message", message));
	}

	/** Packs audio into text that a browser can play directly. */
	private static String dataUrl(AudioClip clip) {
		return "data:" + clip.mimeType() + ";base64," + Base64.getEncoder().encodeToString(clip.bytes());
	}
}
