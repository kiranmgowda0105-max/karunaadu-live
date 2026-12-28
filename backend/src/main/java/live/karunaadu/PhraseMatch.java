package live.karunaadu;

import java.util.Locale;

/**
 * Decides how close the player's words are to a Kannada phrase. The AI has no say in this.
 *
 * Both are written in simple English letters first, so Kannada script and "swalpa kadime maadi" can be compared.
 * Then we count how many letters must change to turn one into the other. Extra words around the phrase don't matter.
 */
final class PhraseMatch {

	/** This much of the phrase must be right. Learners and speech-to-text both make small mistakes. */
	static final double RIGHT = 0.68;
	static final double CLOSE = 0.45;

	private PhraseMatch() {
	}

	/** From 0 (nothing alike) to 1 (the same). */
	static double compare(String heard, String kannada, String say) {
		String mine = simple(KannadaSpelling.inEnglishLetters(heard));
		return Math.max(share(mine, simple(KannadaSpelling.inEnglishLetters(kannada))), share(mine, simple(say)));
	}

	/** People spell the same sound in many ways: "maadi" or "madi", "thumba" or "tumba". */
	private static String simple(String text) {
		return text.toLowerCase(Locale.ROOT)
			.replaceAll("\\b1\\b", "ondu")
			.replaceAll("[^a-z]", "")
			.replace("ee", "i")
			.replace("oo", "u")
			.replace("w", "v")
			.replace("ph", "f")
			.replace("c", "k")
			.replace("h", "")
			.replaceAll("(.)\\1+", "$1");
	}

	/** The changes needed to find the phrase somewhere inside the player's words (Levenshtein distance). */
	private static double share(String heard, String phrase) {
		if (phrase.isEmpty() || heard.isEmpty()) {
			return 0;
		}
		int[] before = new int[heard.length() + 1]; // All 0: the phrase may start anywhere.
		for (int i = 1; i <= phrase.length(); i++) {
			int[] now = new int[heard.length() + 1];
			now[0] = i;
			for (int j = 1; j <= heard.length(); j++) {
				int changed = before[j - 1] + (phrase.charAt(i - 1) == heard.charAt(j - 1) ? 0 : 1);
				now[j] = Math.min(changed, 1 + Math.min(before[j], now[j - 1]));
			}
			before = now;
		}
		int fewest = phrase.length();
		for (int changes : before) {
			fewest = Math.min(fewest, changes);
		}
		return 1 - (double) fewest / phrase.length();
	}
}
