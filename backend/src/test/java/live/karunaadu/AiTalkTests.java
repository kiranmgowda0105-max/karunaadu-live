package live.karunaadu;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

class AiTalkTests {

	private static final String DEVICE = "device-0123456789abcdef";
	private static final String GOOD = """
			{"kannada":"ಹತ್ತು ರೂಪಾಯಿ","say":"Hattu roopaayi","meaning":"Ten rupees",
			"next_kannada":"ಕೊಡಿ","next_say":"Kodi","next_meaning":"Please give"}""";

	private String heard = "How much?";
	private String answer = "```json\n" + GOOD + "\n```";
	private boolean broken;
	private int voices;
	private List<Map<String, String>> sent;
	private AiTalk talk;

	private final SarvamClient sarvam = new SarvamClient("not-a-real-key") {
		@Override
		public String transcribe(AudioClip clip, String language) {
			return heard;
		}

		@Override
		public String chat(List<Map<String, String>> messages) {
			sent = messages;
			if (broken) {
				throw new VoiceException("Sarvam is down.");
			}
			return answer;
		}

		@Override
		public AudioClip speakKannada(String text, boolean woman) {
			voices++;
			return new AudioClip(new byte[] { 1 }, "audio/mpeg");
		}
	};

	@BeforeEach
	void setUp() throws Exception {
		var json = JsonMapper.builder().build();
		talk = new AiTalk(json, new KannadaLines(json, sarvam, ""), sarvam, new TextSafety(),
				new VoiceLimiter(3, 100, 100, 100));
	}

	private AiTalk.Opening start() {
		return talk.start(DEVICE, "en-IN", "tea", "Ramesh", "shopkeeper", false);
	}

	@Test
	void everySituationIsComplete() {
		for (String id : talk.situations().propertyNames()) {
			var opening = talk.start(DEVICE, "hi-IN", id, "Ramesh", "neighbour", false);
			assertThat(opening.line().kannada()).as(id).isNotBlank();
			assertThat(opening.goal()).isNotBlank();
			assertThat(opening.tips()).hasSize(3).allSatisfy(tip -> assertThat(tip.meaning()).isNotBlank());
		}
	}

	@Test
	void answersWhatThePlayerSaid() {
		String id = start().talk();
		var reply = talk.hear(id, DEVICE, new AudioClip(new byte[1], "audio/wav"));
		assertThat(reply.heard()).isEqualTo("How much?");
		assertThat(reply.line().meaning()).isEqualTo("Ten rupees");
		assertThat(reply.next().say()).isEqualTo("Kodi");
		assertThat(reply.problem()).isNull();
		assertThat(sent.getFirst().get("content")).contains("Ramesh", "tea stall");
		assertThat(sent.getLast()).containsEntry("content", "How much?");

		int number = Integer.parseInt(reply.line().voice().substring(reply.line().voice().lastIndexOf('/') + 1));
		assertThat(talk.voice(id, number)).isNotNull();
		talk.voice(id, number);
		assertThat(voices).isEqualTo(1);
		assertThat(talk.voice(id, 99)).isNull();
	}

	@Test
	void neverGoesSilent() {
		String id = start().talk();
		broken = true;
		var first = talk.read(id, DEVICE, "Hello");
		assertThat(first.line().kannada()).isNotBlank();
		assertThat(first.problem()).contains("Sarvam is down");
		broken = false;
		answer = "not json";
		assertThat(talk.read(id, DEVICE, "Hello").line()).isNotEqualTo(first.line());
		heard = "";
		assertThat(talk.hear(id, DEVICE, new AudioClip(new byte[1], "audio/wav")).line().say()).isEqualTo("Innomme heli");
		// The limit of 3 a minute is used up now, but the person still says something.
		assertThat(talk.read(id, DEVICE, "Hello").line().kannada()).isNotBlank();
	}

	@Test
	void spellsOutKannadaWhenTheModelForgets() {
		answer = GOOD.replace("Hattu roopaayi", "ಹತ್ತು ರೂಪಾಯಿ");
		assertThat(talk.read(start().talk(), DEVICE, "Hello").line().say()).isEqualTo("Hattu roopaayi");
		assertThat(KannadaSpelling.inEnglishLetters("ಮೆಜೆಸ್ಟಿಕ್‌ಗೆ ಎಂ.ಜಿ. ಚೆನ್ನಾಗಿದೆ")).isEqualTo("Mejestikge em.ji. chennaagide");
	}

	@Test
	void onlyItsOwnPlayerCanUseATalk() {
		String id = start().talk();
		assertThatThrownBy(() -> talk.read(id, "another-0123456789", "Hello")).isInstanceOf(VoiceException.class);
		assertThatThrownBy(() -> talk.start(DEVICE, "en-IN", "nothing", "Ramesh", "elder", false))
			.isInstanceOf(VoiceException.class);
	}
}
