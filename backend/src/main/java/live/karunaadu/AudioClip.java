package live.karunaadu;

/** A piece of audio and its type, for example "audio/webm". Kept in memory only, never saved. */
public record AudioClip(byte[] bytes, String mimeType) {

	/** Works out the type from the first bytes, because we don't trust what a browser claims. */
	public static AudioClip fromBrowser(byte[] bytes) {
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
