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
		public AudioClip speakKannada(String text, boolean woman) {
			calls.incrementAndGet();
			if (broken) {
				throw new VoiceException("no");
			}
			return new AudioClip(text.getBytes(java.nio.charset.StandardCharsets.UTF_8), "audio/mpeg");
		}
	};

	private KannadaLines lines() throws Exception {
		return new KannadaLines(JsonMapper.builder().build(), sarvam, "");
	}

	@Test
	void everyLineIsComplete() throws Exception {
		var file = lines().all();
		assertThat(file.path("status").asString()).contains("NEEDS CHECKING");
		for (var line : file.path("lines")) {
			for (String part : new String[] { "kannada", "say", "english", "who" }) {
				assertThat(line.path(part).asString("")).isNotBlank();
			}
			assertThat(line.path("checked").asString()).isIn("yes", "no");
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
