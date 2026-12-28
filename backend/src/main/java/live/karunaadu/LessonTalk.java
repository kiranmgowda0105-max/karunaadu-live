package live.karunaadu;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;

/**
 * While a lesson is running, voice clips come here instead of CityTalk.
 * Speech-to-text writes down the words, and we compare them with the phrase. Players' voices are never saved.
 */
@Component
class LessonTalk {

	private static final Logger log = LoggerFactory.getLogger(LessonTalk.class);

	private final City city;
	private final CityTalk talk;
	private final VoiceTranslator translator;
	private final KannadaLines lines;
	private final VoiceLimiter limiter;
	/** "phrase language" -> our own fixed sentence, spoken. So each one is paid for once, not in every lesson. */
	private final Map<String, AudioClip> meanings = new ConcurrentHashMap<>();

	LessonTalk(City city, CityTalk talk, VoiceTranslator translator, KannadaLines lines,
			@Value("${lesson.limit.per-day}") int perDay,
			@Value("${lesson.limit.per-player-per-day}") int perPlayerPerDay) {
		this.city = city;
		this.talk = talk;
		this.translator = translator;
		this.lines = lines;
		// Only listening is paid for, which is about a tenth of a full translation. So lessons have their own limit.
		this.limiter = new VoiceLimiter(15, 40, perDay, perPlayerPerDay);
	}

	/** Returns false when no lesson is running, so that the clip is translated as usual. */
	boolean voice(Player from, byte[] bytes) {
		Lesson lesson = city.runningLesson(from);
		if (lesson == null) {
			return false;
		}
		if (from == lesson.learner && lesson.stage() == Lesson.Stage.SAY) {
			talk.fail(from, "Listen to " + lesson.teacher.name + " first.");
			return true;
		}
		int number = lesson.number();
		JsonNode line = lines.all().path("lines").path(Lesson.PHRASES.get(number));
		talk.start(from, limiter, true, (to, translate) -> {
			AudioClip clip = AudioClip.fromBrowser(bytes);
			String words = translator.understand(clip, Languages.KANNADA);
			double alike = PhraseMatch.compare(words, line.path("kannada").asString(), line.path("say").asString());
			String voice = CityTalk.dataUrl(clip);
			if (from == lesson.teacher) {
				// Locals say things in their own way, so this only catches a clip about something else.
				if (alike < PhraseMatch.CLOSE) {
					throw new VoiceException("That didn't sound like the phrase on the card. Please say it once more.");
				}
				city.taught(lesson, number, voice);
				sayMeaning(lesson, line, Lesson.PHRASES.get(number));
			}
			else {
				city.repeated(lesson, number, words, alike >= PhraseMatch.RIGHT, voice);
			}
		});
		return true;
	}

	/** After the real voice, the newcomer hears the meaning. If that fails, they can still read it. */
	private void sayMeaning(Lesson lesson, JsonNode line, String id) {
		String language = lesson.learner.language;
		if (language.equals(Languages.KANNADA)) {
			return;
		}
		String meaning = Languages.meaning(language, id, line.path("english").asString());
		try {
			AudioClip spoken = meanings.computeIfAbsent(id + " " + language, key -> translator.speak(meaning, language));
			city.tellMeaning(lesson, CityTalk.dataUrl(spoken));
		}
		catch (VoiceException e) {
			log.warn("No voice for the meaning of {} in {}", id, language);
		}
	}
}
