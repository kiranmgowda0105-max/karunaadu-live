package live.karunaadu;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;

import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Stands in for Sarvam while testing, so tests cost nothing.
 * Only used when the server is started with the "fake" profile. It never calls the internet.
 */
@Component
@Primary
@Profile("fake")
class FakeSarvamClient extends SarvamClient {

	private static final int RATE = 8000;

	FakeSarvamClient() {
		super("not-a-real-key");
	}

	@Override
	public String transcribe(AudioClip clip, String language) {
		pause(400);
		return switch (language) {
			// Holds all three lesson phrases, so a whole lesson can be tried with beeps.
			case "kn-IN" -> "ನಮಸ್ಕಾರ ಇದು ಎಷ್ಟು ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ ಧನ್ಯವಾದಗಳು ಸ್ವಲ್ಪ ಅಡ್ಜಸ್ಟ್ ಮಾಡಿ";
			case "hi-IN" -> "नमस्ते";
			default -> "Hello";
		};
	}

	@Override
	public String translate(String text, String from, String to) {
		pause(400);
		return "[test " + to.substring(0, 2) + "] " + text;
	}

	@Override
	public String chat(java.util.List<java.util.Map<String, String>> messages) {
		pause(500);
		return """
				{"kannada":"ಹೌದು, ಬನ್ನಿ","say":"Haudu, banni","meaning":"[test] You said: %s",
				"next_kannada":"ಧನ್ಯವಾದಗಳು","next_say":"Dhanyavaadagalu","next_meaning":"Thank you"}
				""".formatted(messages.getLast().get("content").replaceAll("[\"\\\\\\s]+", " "));
	}

	@Override
	public AudioClip speakKannada(String text, boolean woman) {
		return speak(text, "kn-IN");
	}

	/** A half-second beep instead of a voice. */
	@Override
	public AudioClip speak(String text, String language) {
		pause(300);
		int samples = RATE / 2;
		ByteBuffer wav = ByteBuffer.allocate(44 + samples * 2).order(ByteOrder.LITTLE_ENDIAN);
		wav.put(ascii("RIFF")).putInt(36 + samples * 2).put(ascii("WAVEfmt ")).putInt(16);
		wav.putShort((short) 1).putShort((short) 1).putInt(RATE).putInt(RATE * 2).putShort((short) 2);
		wav.putShort((short) 16).put(ascii("data")).putInt(samples * 2);
		for (int i = 0; i < samples; i++) {
			wav.putShort((short) (4000 * Math.sin(2 * Math.PI * 440 * i / RATE)));
		}
		return new AudioClip(wav.array(), "audio/wav");
	}

	private static byte[] ascii(String text) {
		return text.getBytes(StandardCharsets.US_ASCII);
	}

	private static void pause(long ms) {
		try {
			Thread.sleep(ms);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}
}
