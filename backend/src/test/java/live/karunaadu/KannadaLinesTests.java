package live.karunaadu;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

class KannadaLinesTests {

	private final AtomicInteger calls = new AtomicInteger();
	private boolean broken;

	private final SarvamClient sarvam = new SarvamClient("not-a-real-key") {
		@Override
		public AudioClip speak(String text, String language) {
			calls.incrementAndGet();
			if (broken) {
				throw new VoiceException("no");
			}
			return new AudioClip(text.getBytes(java.nio.charset.StandardCharsets.UTF_8), "audio/mpeg");
		}
	};

	private KannadaLines lines() throws Exception {
		return new KannadaLines(JsonMapper.builder().build(), sarvam);
	}

	@Test
	void everyLessonUsesLinesThatExistAndAreComplete() throws Exception {
		var file = lines().all();
		assertThat(file.path("status").asString()).contains("NEEDS CHECKING");
		for (var lesson : file.path("lessons")) {
			assertThat(lesson.size()).isEqualTo(3);
			for (var id : lesson) {
				assertThat(file.path("lines").has(id.asString())).as(id.asString()).isTrue();
			}
		}
		for (var line : file.path("lines")) {
			for (String part : new String[] { "kannada", "say", "english", "hindi" }) {
				assertThat(line.path(part).asString("")).isNotBlank();
			}
		}
	}

	@Test
	void aVoiceIsMadeOnlyOnce() throws Exception {
		var lines = lines();
		assertThat(lines.voice("hello").getStatusCode().value()).isEqualTo(200);
		assertThat(lines.voice("hello").getBody()).isNotEmpty();
		assertThat(calls).hasValue(1);
	}

	@Test
	void unknownLinesNeverReachSarvam() throws Exception {
		assertThat(lines().voice("say-anything").getStatusCode().value()).isEqualTo(404);
		assertThat(calls).hasValue(0);
	}

	@Test
	void afterAFailureItRests() throws Exception {
		broken = true;
		var lines = lines();
		assertThat(lines.voice("hello").getStatusCode().value()).isEqualTo(503);
		assertThat(lines.voice("thanks").getStatusCode().value()).isEqualTo(503);
		assertThat(calls).hasValue(1);
	}
}
