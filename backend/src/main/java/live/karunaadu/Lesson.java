package live.karunaadu;

import java.util.List;
import java.util.Map;

/**
 * The rules of one lesson: a local teaches a newcomer three phrases.
 * For each phrase the local says it, the newcomer repeats it, and the local judges it.
 *
 * There is no network and no AI in here. Only City uses it, one thread at a time.
 */
class Lesson {

	enum Stage {
		/** The local says the phrase. */
		SAY,
		/** The newcomer repeats it. */
		REPEAT,
		/** The local presses "Correct" or "Again". */
		JUDGE,
		/** All phrases are learned. */
		DONE
	}

	/** What one press of "Correct" or "Again" brought. */
	enum Result {
		NOTHING, LEARNED,
		/** Right on the first try, after hearing it only once. */
		LEARNED_AT_ONCE
	}

	/** Ids from kannada-lines.json. */
	static final List<String> PHRASES = List.of("how-much", "reduce", "thanks");

	final Player teacher;
	final Player learner;

	/** The phrase they are on now. 0 is the first one. LessonTalk reads these two from another thread. */
	private volatile int number;
	private volatile Stage stage = Stage.SAY;
	/** The words that speech-to-text heard from the newcomer. Empty before the first try. */
	private String heard = "";
	/** Were those words close enough to the phrase? */
	private boolean wordsMatch;
	/** Did the newcomer need the phrase more than once? */
	private boolean helped;

	Lesson(Player teacher, Player learner) {
		this.teacher = teacher;
		this.learner = learner;
	}

	int number() {
		return number;
	}

	Stage stage() {
		return stage;
	}

	String phrase() {
		return PHRASES.get(number);
	}

	/** The local said the phrase. They may say it again at any time, and then the newcomer tries again. */
	void taught(int phrase) {
		checkStillOn(phrase);
		helped = helped || stage != Stage.SAY;
		stage = Stage.REPEAT;
		heard = "";
		wordsMatch = false;
	}

	/** The newcomer tried it. This alone never finishes a phrase: the local decides next. */
	void repeated(int phrase, String words, boolean match) {
		checkStillOn(phrase);
		if (stage != Stage.REPEAT) {
			throw new VoiceException("Listen to the phrase first.");
		}
		heard = words;
		wordsMatch = match;
		stage = Stage.JUDGE;
	}

	/**
	 * The local pressed "Correct" or "Again". A phrase counts only when the local AND speech-to-text agree.
	 */
	Result judge(boolean correct) {
		if (stage != Stage.JUDGE) {
			return Result.NOTHING; // Nothing to judge now. The local may have tapped twice.
		}
		boolean bothAgree = correct && wordsMatch;
		if (!bothAgree) {
			stage = Stage.REPEAT; // The same phrase once more.
			helped = true;
			return Result.NOTHING;
		}
		// Learned! Go to the next phrase, and forget the last try.
		number++;
		heard = "";
		wordsMatch = false;
		boolean wasLast = number == PHRASES.size();
		stage = wasLast ? Stage.DONE : Stage.SAY;
		Result result = helped ? Result.LEARNED : Result.LEARNED_AT_ONCE;
		helped = false;
		return result;
	}

	/** Turning speech into words takes a moment, and the lesson may have moved on meanwhile. */
	private void checkStillOn(int phrase) {
		if (stage == Stage.DONE || phrase != number) {
			throw new VoiceException("That phrase is already finished.");
		}
	}

	/** Everything both pages need to draw the card. */
	Map<String, Object> card() {
		return Map.of("type", "lesson", "teacher", teacher.id, "phrases", PHRASES, "number", number, "stage",
				stage.name().toLowerCase(), "heard", heard, "match", wordsMatch);
	}
}
