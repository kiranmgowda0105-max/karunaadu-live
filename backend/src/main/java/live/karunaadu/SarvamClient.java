package live.karunaadu;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/** The only class that talks to Sarvam, and the only one that uses the key. */
@Component
public class SarvamClient {

	private record Transcript(String transcript) {
	}

	private record Translation(String translated_text) {
	}

	private record Chat(List<Choice> choices) {
		private record Choice(Message message) {
		}

		private record Message(String content) {
		}
	}

	private record Speech(List<String> audios) {
	}

	private static final Logger log = LoggerFactory.getLogger(SarvamClient.class);

	private static final Map<String, String> VOICES = Map.of(
			"kn-IN", "chaitra_kn_conversation",
			"hi-IN", "simran_hi_conversation",
			"en-IN", "simran_en_conversation");

	private static final String KANNADA_MAN = "chetan_kn_conversation";

	/** The parts of an AI person's answer. Sarvam makes sure that every answer has exactly these. */
	private static final List<String> ANSWER = List.of("kannada", "say", "meaning", "next_kannada", "next_say",
			"next_meaning");

	private final RestClient http;

	@Autowired
	public SarvamClient(@Value("${SARVAM_API_KEY:}") String key) {
		this(RestClient.builder().requestFactory(requestFactory()), key);
	}

	SarvamClient(RestClient.Builder builder, String key) {
		this.http = builder.baseUrl("https://api.sarvam.ai").defaultHeader("api-subscription-key", key).build();
	}

	/** Speech to text, in the language that was spoken. */
	public String transcribe(AudioClip clip, String language) {
		ByteArrayResource file = new ByteArrayResource(clip.bytes()) {
			@Override
			public String getFilename() {
				return clip.fileName();
			}
		};
		HttpHeaders fileHeaders = new HttpHeaders();
		fileHeaders.setContentType(MediaType.parseMediaType(clip.mimeType()));

		MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
		form.add("file", new HttpEntity<>(file, fileHeaders));
		form.add("model", "saaras:v4");
		form.add("mode", "transcribe");
		form.add("language_code", language);

		Transcript result = post("/speech-to-text", MediaType.MULTIPART_FORM_DATA, form, Transcript.class);
		return result.transcript() == null ? "" : result.transcript().strip();
	}

	public String translate(String text, String from, String to) {
		Translation result = post("/translate", MediaType.APPLICATION_JSON,
				Map.of("input", text, "source_language_code", from, "target_language_code", to,
						"model", "sarvam-translate:v1"),
				Translation.class);
		if (result.translated_text() == null || result.translated_text().isBlank()) {
			throw new VoiceException("The translation came back empty. Please try again.");
		}
		return result.translated_text().strip();
	}

	/** The next answer in a conversation, as JSON text with the parts named in ANSWER. */
	public String chat(List<Map<String, String>> messages) {
		// The order matters: the model writes the Kannada first, then the other parts to match it.
		Map<String, Object> parts = new LinkedHashMap<>();
		ANSWER.forEach(name -> parts.put(name, Map.of("type", "string")));
		Map<String, Object> shape = Map.of("type", "object", "properties", parts, "required", ANSWER,
				"additionalProperties", false);
		Chat result = post("/v2/chat/completions", MediaType.APPLICATION_JSON,
				Map.of("model", "sarvam-105b-conversations", "messages", messages, "max_tokens", 900, "response_format",
						Map.of("type", "json_schema", "json_schema",
								Map.of("name", "answer", "strict", true, "schema", shape))),
				Chat.class);
		if (result.choices() == null || result.choices().isEmpty() || result.choices().getFirst().message() == null
				|| result.choices().getFirst().message().content() == null) {
			throw new VoiceException("The AI's answer came back empty.");
		}
		return result.choices().getFirst().message().content();
	}

	/** Text to speech, as an MP3. */
	public AudioClip speak(String text, String language) {
		return speak(text, language, VOICES.get(language));
	}

	/** The people of the city are men and women, so they need two voices. */
	public AudioClip speakKannada(String text, boolean woman) {
		return speak(text, "kn-IN", woman ? VOICES.get("kn-IN") : KANNADA_MAN);
	}

	private AudioClip speak(String text, String language, String speaker) {
		Speech result = post("/text-to-speech", MediaType.APPLICATION_JSON,
				Map.of("text", text, "language_code", language, "model", "bulbul:v4-flash",
						"speaker", speaker, "output_audio_codec", "mp3"),
				Speech.class);
		if (result.audios() == null || result.audios().isEmpty()) {
			throw new VoiceException("The translated voice came back empty. Please try again.");
		}
		return new AudioClip(Base64.getDecoder().decode(result.audios().getFirst()), "audio/mpeg");
	}

	private <T> T post(String path, MediaType type, Object body, Class<T> resultType) {
		try {
			T result = http.post().uri(path).contentType(type).body(body).retrieve().body(resultType);
			if (result == null) {
				throw new VoiceException("The translation service sent an empty reply. Please try again.");
			}
			return result;
		}
		catch (RestClientResponseException e) {
			// Log only the status: the reply could repeat what the player said.
			int status = e.getStatusCode().value();
			log.warn("Sarvam {} failed with status {}", path, status);
			throw new VoiceException(status == 429 ? "Too many people are talking right now. Try again in a moment."
					: "The translation service could not handle that. Please try again.", e);
		}
		catch (RestClientException e) {
			log.warn("Sarvam {} could not be reached: {}", path, e.getClass().getSimpleName());
			throw new VoiceException("The translation service did not answer. Please try again.", e);
		}
	}

	private static JdkClientHttpRequestFactory requestFactory() {
		HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
		JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
		factory.setReadTimeout(Duration.ofSeconds(20));
		return factory;
	}
}
