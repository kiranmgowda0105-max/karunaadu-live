package live.karunaadu;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class MissionsTests {

	private static final String DEVICE = "device-0123456789abcdef";
	private static final AudioClip CLIP = new AudioClip(new byte[1], "audio/wav");

	private String heard = "";
	private int listened;
	private final ScoreCard cards = new ScoreCard("test-secret");
	private KannadaLines lines;
	private Missions missions;

	private final SarvamClient sarvam = new SarvamClient("not-a-real-key") {
		@Override
		public String transcribe(AudioClip clip, String language) {
			assertThat(language).isEqualTo("kn-IN");
			listened++;
			return heard;
		}
	};

	@BeforeEach
	void setUp() throws Exception {
		var json = JsonMapper.builder().build();
		lines = new KannadaLines(json, sarvam, "");
		missions = new Missions(json, lines, sarvam, new TextSafety(), cards, 5, 5);
	}

	private JsonNode line(String id) {
		return lines.all().path("lines").path(id);
	}

	@Test
	void everyMissionIsComplete() {
		assertThat(missions.all().propertyNames()).hasSize(8);
		for (JsonNode mission : missions.all()) {
			for (String part : new String[] { "title", "goal", "person", "job", "place" }) {
				assertThat(mission.path(part).asString("")).isNotBlank();
			}
			assertThat(mission.path("steps").size()).isBetween(3, 5);
			for (JsonNode step : mission.path("steps")) {
				assertThat(line(step.path("hear").asString()).path("kannada").asString("")).isNotBlank();
				assertThat(line(step.path("say").asString()).path("kannada").asString("")).isNotBlank();
			}
			assertThat(mission.has("end") || mission.has("follow")).isTrue();
			assertThat(mission.has("end") && line(mission.path("end").asString()).isMissingNode()).isFalse();
		}
	}

	/** Nobody passes a step with one of the other phrases, or by repeating what the person said. */
	@Test
	void everyPhraseIsAcceptedAndNoOtherOne() {
		for (JsonNode mission : missions.all()) {
			for (JsonNode step : mission.path("steps")) {
				JsonNode want = line(step.path("say").asString());
				String kannada = want.path("kannada").asString();
				String say = want.path("say").asString();
				assertThat(PhraseMatch.compare(kannada, kannada, say)).isEqualTo(1);
				assertThat(PhraseMatch.compare(say, kannada, say)).isEqualTo(1);
				List<String> others = new ArrayList<>(List.of(step.path("hear").asString()));
				mission.path("steps").forEach(other -> others.add(other.path("say").asString()));
				others.remove(step.path("say").asString());
				for (String id : others) {
					assertThat(PhraseMatch.compare(line(id).path("kannada").asString(), kannada, say))
						.as(id + " for " + step.path("say").asString()).isLessThan(PhraseMatch.RIGHT);
				}
			}
		}
	}

	@Test
	void smallMistakesAreFine() {
		String kannada = "ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ";
		String say = "Swalpa kadime maadi";
		assertThat(PhraseMatch.compare("ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ.", kannada, say)).isEqualTo(1);
		assertThat(PhraseMatch.compare("svalpa kadme madi", kannada, say)).isGreaterThan(PhraseMatch.RIGHT);
		assertThat(PhraseMatch.compare("ಅಣ್ಣಾ, ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ ಪ್ಲೀಸ್", kannada, say)).isEqualTo(1);
		assertThat(PhraseMatch.compare("please reduce the price", kannada, say)).isLessThan(PhraseMatch.RIGHT);
		assertThat(PhraseMatch.compare("हैलो", kannada, say)).isZero();
	}

	@Test
	void pointsDependOnHowYouAnswered() {
		var started = missions.start(DEVICE, "coffee", null, null);
		String run = started.run();
		assertThat(started.step().say()).isEqualTo("coffee");
		assertThat(started.step().choices()).hasSize(3).contains("coffee");

		heard = "ನಮಸ್ಕಾರ";
		var wrong = missions.hear(run, DEVICE, CLIP);
		assertThat(wrong.result()).isNotEqualTo("right");
		assertThat(wrong.step().number()).isEqualTo(1);

		heard = "ಒಂದು ಫಿಲ್ಟರ್ ಕಾಫಿ ಕೊಡಿ";
		assertThat(missions.hear(run, DEVICE, CLIP).gained()).isEqualTo(20);
		heard = "ಸಕ್ಕರೆ ಕಡಿಮೆ ಹಾಕಿ";
		assertThat(missions.hear(run, DEVICE, CLIP).gained()).isEqualTo(30);
		assertThat(missions.read(run, DEVICE, "idu eshtu").gained()).isEqualTo(15);
		var last = missions.pick(run, DEVICE, "thanks");
		assertThat(last.gained()).isEqualTo(10);
		assertThat(last.step().done()).isTrue();
		assertThat(last.step().hear()).isEqualTo("m-come-again");
		assertThat(last.step().points()).isEqualTo(75);
		assertThat(missions.best(last.card())).isEqualTo(Map.of("coffee", 75));
		assertThatThrownBy(() -> missions.read(run, DEVICE, "again")).isInstanceOf(VoiceException.class);
	}

	@Test
	void theServerKnowsTheWay() {
		var started = missions.start(DEVICE, "way", List.of("dir-left", "nonsense"), null);
		String run = started.run();
		assertThatThrownBy(() -> missions.walk(run, DEVICE, "dir-left")).isInstanceOf(VoiceException.class);
		missions.pick(run, DEVICE, "help");
		missions.pick(run, DEVICE, "bus-stop");
		var told = missions.pick(run, DEVICE, "which-way").step();
		assertThat(told.follow()).isTrue();
		assertThat(told.done()).isFalse();
		assertThat(told.hear()).isEqualTo("dir-left");
		assertThat(missions.walk(run, DEVICE, "dir-right").result()).isEqualTo("wrong");
		var arrived = missions.walk(run, DEVICE, "dir-left");
		assertThat(arrived.step().done()).isTrue();
		assertThat(arrived.step().points()).isEqualTo(40);
		assertThatThrownBy(() -> missions.start(DEVICE, "way", List.of("nonsense"), null))
			.isInstanceOf(VoiceException.class);
	}

	@Test
	void theBestScoreStaysOnTheCard() {
		String before = cards.write(Map.of("coffee", 120, "bus", 40));
		String run = missions.start(DEVICE, "coffee", null, before).run();
		Missions.Answer answer = null;
		for (String line : List.of("coffee", "less-sugar", "how-much", "thanks")) {
			answer = missions.pick(run, DEVICE, line);
		}
		assertThat(missions.best(answer.card())).isEqualTo(Map.of("coffee", 120, "bus", 40));
	}

	@Test
	void aChangedCardIsNotAccepted() {
		String card = cards.write(Map.of("coffee", 40));
		assertThat(cards.read(card)).isEqualTo(Map.of("coffee", 40));
		assertThat(cards.read(card.replace("40", "900"))).isEmpty();
		assertThat(new ScoreCard("another-secret").read(card)).isEmpty();
		for (String bad : new String[] { null, "", ".", "coffee:1", "x".repeat(5000) }) {
			assertThat(cards.read(bad)).isEmpty();
		}
	}

	@Test
	void limitsAndOwnership() {
		String run = missions.start(DEVICE, "coffee", null, null).run();
		assertThatThrownBy(() -> missions.pick(run, "someone-else-0123456789", "coffee"))
			.isInstanceOf(VoiceException.class);
		assertThatThrownBy(() -> missions.start(DEVICE, "nothing", null, null)).isInstanceOf(VoiceException.class);
		heard = "ಬೇರೆ";
		for (int i = 0; i < 5; i++) {
			missions.hear(run, DEVICE, CLIP);
		}
		assertThatThrownBy(() -> missions.hear(run, DEVICE, CLIP)).hasMessageContaining("still type");
		assertThat(listened).isEqualTo(5);
		assertThat(missions.read(run, DEVICE, "ondu filter coffee kodi").result()).isEqualTo("right");
	}
}
