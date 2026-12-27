package live.karunaadu;

import java.util.function.Supplier;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * The three steps that turn a recorded clip into something the listener understands.
 * They are separate so each result can be sent as soon as it is ready.
 */
@Component
public class VoiceTranslator {

	private static final Logger log = LoggerFactory.getLogger(VoiceTranslator.class);

	private final SarvamClient sarvam;
	private final TextSafety safety;

	public VoiceTranslator(SarvamClient sarvam, TextSafety safety) {
		this.sarvam = sarvam;
		this.safety = safety;
	}

	/** Step 1: what was said, in the speaker's language. */
	public String understand(AudioClip clip, String language) {
		String original = timed("speech-to-text", () -> sarvam.transcribe(clip, language));
		if (original.isBlank()) {
			throw new VoiceException("We couldn't hear any words. Please try again.");
		}
		checkSafe(original);
		return original;
	}

	/** Step 2: what it means, in the listener's language. */
	public String translate(String original, String from, String to) {
		String translated = timed("translate", () -> sarvam.translate(original, from, to));
		checkSafe(translated);
		return translated;
	}

	/** Step 3: the translation, spoken aloud. */
	public AudioClip speak(String translated, String language) {
		return timed("text-to-speech", () -> sarvam.speak(translated, language));
	}

	private void checkSafe(String text) {
		if (safety.isAbusive(text)) {
			throw new VoiceException("That message was not delivered because it may be abusive.");
		}
	}

	private static <T> T timed(String step, Supplier<T> work) {
		long start = System.nanoTime();
		try {
			return work.get();
		}
		finally {
			log.info("{} took {} ms", step, (System.nanoTime() - start) / 1_000_000);
		}
	}
}
