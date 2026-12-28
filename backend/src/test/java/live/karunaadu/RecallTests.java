package live.karunaadu;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

class RecallTests {

	private static final String DEVICE = "device-0123456789abcdef";
	private static final AudioClip CLIP = new AudioClip(new byte[1], "audio/wav");

	private String heard = "";
	private Recall recall;

	private final SarvamClient sarvam = new SarvamClient("not-a-real-key") {
		@Override
		public String transcribe(AudioClip clip, String language) {
			return heard;
		}
	};

	@BeforeEach
	void setUp() throws Exception {
		var lines = new KannadaLines(JsonMapper.builder().build(), sarvam, "");
		recall = new Recall(lines, sarvam, new TextSafety(), new ScoreCard("test-secret"), 50, 50);
	}

	private Recall.Answer say(String line, String card, String words) {
		heard = words;
		return recall.hear(recall.start(DEVICE, line, card), DEVICE, CLIP);
	}

	@Test
	void aPhraseWithoutHelpBringsPointsOnce() {
		var first = say("slang-adjust", null, "ಸ್ವಲ್ಪ ಅಡ್ಜಸ್ಟ್ ಮಾಡಿ");
		assertThat(first.result()).isEqualTo("right");
		assertThat(first.earned()).isEqualTo(Recall.POINTS);
		assertThat(recall.points(first.card())).isEqualTo(Recall.POINTS);
		var again = say("slang-adjust", first.card(), "swalpa adjust maadi");
		assertThat(again.result()).isEqualTo("right");
		assertThat(again.earned()).isZero();
		assertThat(say("slang-oota", first.card(), "ಊಟ ಆಯ್ತಾ").points()).isEqualTo(2 * Recall.POINTS);
	}

	@Test
	void helpMeansNoPoints() {
		String id = recall.start(DEVICE, "slang-oota", null);
		recall.help(id, DEVICE);
		heard = "ಊಟ ಆಯ್ತಾ";
		var answer = recall.hear(id, DEVICE, CLIP);
		assertThat(answer.result()).isEqualTo("right");
		assertThat(answer.helped()).isTrue();
		assertThat(answer.earned()).isZero();
	}

	@Test
	void wrongWordsAndChangedCardsBringNothing() {
		assertThat(say("slang-oota", null, "ಮೀಟರ್ ಹಾಕಿ").result()).isNotEqualTo("right");
		String card = say("slang-oota", null, "ಊಟ ಆಯ್ತಾ").card();
		assertThat(recall.points(card.replace(":20", ":90"))).isZero();
		assertThatThrownBy(() -> recall.start(DEVICE, "say-anything", null)).isInstanceOf(VoiceException.class);
	}

	/** Every line must be possible to say: its own words have to match. */
	@Test
	void everyLineMatchesItself() throws Exception {
		var file = new KannadaLines(JsonMapper.builder().build(), sarvam, "").all().path("lines");
		for (var line : file) {
			assertThat(PhraseMatch.compare(line.path("kannada").asString(), line.path("kannada").asString(),
					line.path("say").asString())).as(line.path("say").asString()).isGreaterThanOrEqualTo(PhraseMatch.RIGHT);
		}
	}
}
