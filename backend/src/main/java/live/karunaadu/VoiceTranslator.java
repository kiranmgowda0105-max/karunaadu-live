package live.karunaadu;

import java.util.function.Supplier;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** Turns one recorded clip into something the listener can understand. */
@Component
public class VoiceTranslator {

	/** What was said, what it means for the listener, and the audio to play. */
	public record Result(String original, String translated, AudioClip audio) {
	}

	private static final Logger log = LoggerFactory.getLogger(VoiceTranslator.class);

	private final SarvamClient sarvam;
	private final TextSafety safety;

	public VoiceTranslator(SarvamClient sarvam, TextSafety safety) {
		this.sarvam = sarvam;
		this.safety = safety;
	}

	public Result translate(AudioClip clip, String from, String to) {
		String original = timed("speech-to-text", () -> sarvam.transcribe(clip, from));
		if (original.isBlank()) {
			throw new VoiceException("We couldn't hear any words. Please try again.");
		}
		checkSafe(original);

		// Same language: no translation needed, so play the real voice.
		if (from.equals(to)) {
			return new Result(original, original, clip);
		}

		String translated = timed("translate", () -> sarvam.translate(original, from, to));
		checkSafe(translated);
		AudioClip speech = timed("text-to-speech", () -> sarvam.speak(translated, to));
		return new Result(original, translated, speech);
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
