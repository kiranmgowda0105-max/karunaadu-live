package live.karunaadu;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/** Checks the exact requests we send, without calling the real Sarvam. */
class SarvamClientTests {

	private final RestClient.Builder builder = RestClient.builder();
	private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
	private final SarvamClient sarvam = new SarvamClient(builder, "test-key");

	@Test
	void transcribeSendsTheClipAsAForm() {
		server.expect(requestTo("https://api.sarvam.ai/speech-to-text"))
			.andExpect(header("api-subscription-key", "test-key"))
			.andExpect(content().contentTypeCompatibleWith(MediaType.MULTIPART_FORM_DATA))
			.andExpect(content().string(containsString("filename=\"clip.webm\"")))
			.andExpect(content().string(containsString("saaras:v4")))
			.andExpect(content().string(containsString("kn-IN")))
			.andRespond(withSuccess("{\"request_id\":\"1\",\"transcript\":\" ಎಷ್ಟು? \",\"language_code\":\"kn-IN\"}",
					MediaType.APPLICATION_JSON));
		assertEquals("ಎಷ್ಟು?", sarvam.transcribe(new AudioClip(new byte[] { 1 }, "audio/webm"), "kn-IN"));
	}

	@Test
	void translateAndSpeakSendJson() {
		server.expect(requestTo("https://api.sarvam.ai/translate"))
			.andExpect(jsonPath("$.input").value("How much?"))
			.andExpect(jsonPath("$.source_language_code").value("en-IN"))
			.andExpect(jsonPath("$.target_language_code").value("kn-IN"))
			.andRespond(withSuccess("{\"translated_text\":\"ಎಷ್ಟು?\"}", MediaType.APPLICATION_JSON));
		server.expect(requestTo("https://api.sarvam.ai/text-to-speech"))
			.andExpect(jsonPath("$.text").value("ಎಷ್ಟು?"))
			.andExpect(jsonPath("$.language_code").value("kn-IN"))
			.andExpect(jsonPath("$.output_audio_codec").value("mp3"))
			.andRespond(withSuccess("{\"audios\":[\"CQgH\"]}", MediaType.APPLICATION_JSON));

		assertEquals("ಎಷ್ಟು?", sarvam.translate("How much?", "en-IN", "kn-IN"));
		assertArrayEquals(new byte[] { 9, 8, 7 }, sarvam.speak("ಎಷ್ಟು?", "kn-IN").bytes());
	}

	@Test
	void chatAsksForAFixedShape() {
		server.expect(requestTo("https://api.sarvam.ai/v2/chat/completions"))
			.andExpect(header("api-subscription-key", "test-key"))
			.andExpect(jsonPath("$.model").value("sarvam-105b-conversations"))
			.andExpect(jsonPath("$.messages[0].content").value("Hi"))
			.andExpect(jsonPath("$.response_format.json_schema.schema.required[0]").value("kannada"))
			.andRespond(withSuccess("{\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":\"{}\"}}]}",
					MediaType.APPLICATION_JSON));
		assertEquals("{}", sarvam.chat(java.util.List.of(java.util.Map.of("role", "user", "content", "Hi"))));
	}

	@Test
	void busyServiceGivesAFriendlyMessage() {
		server.expect(requestTo("https://api.sarvam.ai/translate"))
			.andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
		VoiceException error = assertThrows(VoiceException.class, () -> sarvam.translate("Hi", "en-IN", "kn-IN"));
		assertTrue(error.getMessage().startsWith("Too many people"));
	}
}
