package live.karunaadu;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

/** The rules of a lesson, without any network. */
class LessonTests {

	private final Lesson lesson = new Lesson(player("1", "kn-IN"), player("2", "hi-IN"));

	private static Player player(String id, String language) {
		return new Player(id, "ticket", "device", "room", "Name", language, 0,
				new Player.Spot(0, 0, 0, 0, "walking", null), new java.util.TreeMap<>());
	}

	/** The local says the phrase and the newcomer repeats it. */
	private void tryPhrase(boolean wordsMatch) {
		lesson.taught(lesson.number());
		lesson.repeated(lesson.number(), "words", wordsMatch);
	}

	@Test
	void theLocalSpeaksFirst() {
		assertThrows(VoiceException.class, () -> lesson.repeated(0, "words", true));
		lesson.taught(0);
		assertEquals(Lesson.Stage.REPEAT, lesson.stage());
	}

	@Test
	void aTryAloneDoesNotFinishThePhrase() {
		tryPhrase(true);
		assertEquals(Lesson.Stage.JUDGE, lesson.stage());
		assertEquals(0, lesson.number());
	}

	@Test
	void theLocalCanSayThePhraseAgain() {
		tryPhrase(false);
		lesson.taught(0);
		assertEquals(Lesson.Stage.REPEAT, lesson.stage());
		assertEquals("", lesson.card().get("heard"));
	}

	@Test
	void lateWordsForAnOldPhraseAreRefused() {
		assertThrows(VoiceException.class, () -> lesson.taught(1));
	}

	// ---- judge() ----

	@Test
	void whenBothAgreeTheNextPhraseStarts() {
		tryPhrase(true);
		lesson.judge(true);
		assertEquals(1, lesson.number());
		assertEquals(Lesson.Stage.SAY, lesson.stage());
		assertEquals("", lesson.card().get("heard"));
	}

	@Test
	void againMeansTryAgain() {
		tryPhrase(true);
		lesson.judge(false);
		assertEquals(0, lesson.number());
		assertEquals(Lesson.Stage.REPEAT, lesson.stage());
	}

	@Test
	void theLocalAloneIsNotEnough() {
		tryPhrase(false);
		lesson.judge(true);
		assertEquals(0, lesson.number());
		assertEquals(Lesson.Stage.REPEAT, lesson.stage());
	}

	@Test
	void aSecondTapDoesNothing() {
		tryPhrase(true);
		lesson.judge(true);
		lesson.judge(true);
		assertEquals(1, lesson.number());
	}

	@Test
	void afterThreePhrasesTheLessonIsDone() {
		for (int i = 0; i < 3; i++) {
			tryPhrase(true);
			lesson.judge(true);
		}
		assertEquals(Lesson.Stage.DONE, lesson.stage());
		assertThrows(VoiceException.class, () -> lesson.taught(3));
	}

	@Test
	void onlyThePhraseThatNeededNoHelpCountsAsLearnedAtOnce() {
		tryPhrase(true);
		assertEquals(Lesson.Result.LEARNED_AT_ONCE, lesson.judge(true));
		tryPhrase(false);
		assertEquals(Lesson.Result.NOTHING, lesson.judge(true));
		lesson.repeated(1, "words", true);
		assertEquals(Lesson.Result.LEARNED, lesson.judge(true));
		lesson.taught(2);
		tryPhrase(true); // The local said it twice.
		assertEquals(Lesson.Result.LEARNED, lesson.judge(true));
		assertEquals(Lesson.Result.NOTHING, lesson.judge(true));
	}
}
