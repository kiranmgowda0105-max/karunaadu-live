package live.karunaadu;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** A piece of audio and its type, for example "audio/webm". Kept in memory only, never saved. */
public record AudioClip(byte[] bytes, String mimeType) {

	/** The page stops at 28 seconds, and Sarvam takes 30. */
	private static final int MOST_SECONDS = 30;
	/** WebM and MP4 don't say their length at the start. 30 seconds of a phone's recording are smaller than this. */
	private static final int MOST_PACKED_BYTES = 750_000;

	/** Works out the type from the first bytes, because we don't trust what a browser claims. */
	public static AudioClip fromBrowser(byte[] bytes) {
		AudioClip clip = withType(bytes);
		boolean tooLong = clip.mimeType.equals("audio/wav") ? wavSeconds(bytes) > MOST_SECONDS : bytes.length > MOST_PACKED_BYTES;
		if (tooLong) {
			throw new VoiceException("That recording is too long. Please speak for less than " + MOST_SECONDS + " seconds.");
		}
		return clip;
	}

	/** A WAV file says at byte 28 how many bytes one second takes. */
	private static double wavSeconds(byte[] bytes) {
		if (bytes.length < 44) {
			throw new VoiceException("That recording is empty.");
		}
		long perSecond = Integer.toUnsignedLong(ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).getInt(28));
		return perSecond == 0 ? Double.MAX_VALUE : (double) (bytes.length - 44) / perSecond;
	}

	private static AudioClip withType(byte[] bytes) {
		if (startsWith(bytes, 0, 0x1A, 0x45, 0xDF, 0xA3)) {
			return new AudioClip(bytes, "audio/webm");
		}
		if (startsWith(bytes, 4, 'f', 't', 'y', 'p')) {
			return new AudioClip(bytes, "audio/mp4");
		}
		if (startsWith(bytes, 0, 'R', 'I', 'F', 'F') && startsWith(bytes, 8, 'W', 'A', 'V', 'E')) {
			return new AudioClip(bytes, "audio/wav");
		}
		throw new VoiceException("That recording format is not supported.");
	}

	String fileName() {
		return "clip." + mimeType.substring(mimeType.indexOf('/') + 1);
	}

	private static boolean startsWith(byte[] bytes, int offset, int... expected) {
		if (bytes.length < offset + expected.length) {
			return false;
		}
		for (int i = 0; i < expected.length; i++) {
			if ((bytes[offset + i] & 0xFF) != expected[i]) {
				return false;
			}
		}
		return true;
	}
}
