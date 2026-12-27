package live.karunaadu;

/** A voice message that could not be delivered. The message is safe to show to the player. */
public class VoiceException extends RuntimeException {

	public VoiceException(String playerMessage) {
		super(playerMessage);
	}

	public VoiceException(String playerMessage, Throwable cause) {
		super(playerMessage, cause);
	}
}
