package live.karunaadu;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;

class AudioClipTests {

	static byte[] wav(int seconds, int bytesPerSecond) {
		return ByteBuffer.allocate(44 + seconds * bytesPerSecond).order(ByteOrder.LITTLE_ENDIAN)
			.put(0, "RIFF".getBytes(StandardCharsets.US_ASCII)).put(8, "WAVE".getBytes(StandardCharsets.US_ASCII))
			.putInt(28, bytesPerSecond).array();
	}

	@Test
	void aClipOfTwentyEightSecondsIsFine() {
		assertThat(AudioClip.fromBrowser(wav(28, 32_000)).mimeType()).isEqualTo("audio/wav");
	}

	/** Small enough for the size limit, but far too long. */
	@Test
	void aLongClipIsRefusedWhateverItsSize() {
		assertThatThrownBy(() -> AudioClip.fromBrowser(wav(60, 16_000))).hasMessageContaining("too long");
		assertThatThrownBy(() -> AudioClip.fromBrowser(wav(2, 0))).hasMessageContaining("too long");
	}
}
