package live.karunaadu;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/** A basic check for abusive words. It compares whole words with blocked-words.txt. */
@Component
public class TextSafety {

	private final Set<String> blocked;

	public TextSafety() {
		try {
			blocked = new ClassPathResource("blocked-words.txt").getContentAsString(StandardCharsets.UTF_8)
				.lines()
				.map(TextSafety::normalise)
				.filter(line -> !line.isEmpty() && !line.startsWith("#"))
				.collect(Collectors.toUnmodifiableSet());
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	public boolean isAbusive(String text) {
		// Split on anything that is not a letter, a vowel sign or a digit.
		return Arrays.stream(normalise(text).split("[^\\p{L}\\p{M}\\p{N}]+")).anyMatch(blocked::contains);
	}

	/** Makes different ways of typing the same word look the same. */
	private static String normalise(String text) {
		return Normalizer.normalize(text, Normalizer.Form.NFC)
			.replaceAll("\\p{Cf}", "")
			.toLowerCase(Locale.ROOT)
			.strip();
	}
}
