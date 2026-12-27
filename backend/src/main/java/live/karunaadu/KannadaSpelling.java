package live.karunaadu;

import java.util.Map;

/**
 * Writes Kannada script in English letters.
 * Every Kannada consonant already contains an "a". A vowel sign replaces that "a", and a virama (್) removes it.
 */
class KannadaSpelling {

	private static final String CONSONANTS = "ಕkಖkhಗgಘghಙngಚchಛchhಜjಝjhಞnyಟtಠthಡdಢdhಣnತtಥthದdಧdhನnಪpಫphಬbಭbhಮmಯyರrಲlವvಶshಷshಸsಹhಳl";
	private static final String SIGNS = "ಾaaಿiೀeeುuೂooೃruೆeೇeೈaiೊoೋoೌau್";
	private static final String VOWELS = "ಅaಆaaಇiಈeeಉuಊooಋruಎeಏeಐaiಒoಓoಔau";

	private static final Map<Character, String> CONSONANT = table(CONSONANTS);
	private static final Map<Character, String> SIGN = table(SIGNS);
	private static final Map<Character, String> VOWEL = table(VOWELS);

	private KannadaSpelling() {
	}

	static boolean isKannada(String text) {
		return text.chars().anyMatch(c -> c >= 0x0C80 && c <= 0x0CFF);
	}

	static String inEnglishLetters(String kannada) {
		StringBuilder out = new StringBuilder();
		for (int i = 0; i < kannada.length(); i++) {
			char c = kannada.charAt(i);
			char next = i + 1 < kannada.length() ? kannada.charAt(i + 1) : ' ';
			if (CONSONANT.containsKey(c)) {
				out.append(CONSONANT.get(c));
				if (!SIGN.containsKey(next)) {
					out.append('a');
				}
			}
			else if (SIGN.containsKey(c)) {
				out.append(SIGN.get(c));
			}
			else if (VOWEL.containsKey(c)) {
				out.append(VOWEL.get(c));
			}
			else if (c == '\u0C82') {
				// This nasal sound is "m" before p, b, m and at the end of a word, otherwise "n".
				out.append("ಪಫಬಭಮ".indexOf(next) >= 0 || !isKannada(String.valueOf(next)) ? 'm' : 'n');
			}
			else if (c != '\u200C' && c != '\u200D') {
				out.append(c);
			}
		}
		return out.isEmpty() ? "" : Character.toUpperCase(out.charAt(0)) + out.substring(1);
	}

	/** Reads "ಕkಖkh" as ಕ -> k, ಖ -> kh. */
	private static Map<Character, String> table(String text) {
		Map<Character, String> found = new java.util.HashMap<>();
		int i = 0;
		while (i < text.length()) {
			int end = i + 1;
			while (end < text.length() && text.charAt(end) < 128) {
				end++;
			}
			found.put(text.charAt(i), text.substring(i + 1, end));
			i = end;
		}
		return found;
	}
}
