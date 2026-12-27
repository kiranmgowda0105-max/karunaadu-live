package live.karunaadu;

import java.io.IOException;
import java.util.Base64;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.BinaryMessage;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.AbstractWebSocketHandler;

import jakarta.annotation.PreDestroy;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Receives each player's messages and passes them to the other person in the room.
 * Text messages carry JSON. A binary message is one recorded voice clip.
 */
@Component
public class VoiceSocketHandler extends AbstractWebSocketHandler {

	/** What a browser may send. Fields that a message type doesn't use are null. */
	record Incoming(String type, String room, String name, String language, String text) {
	}

	private static final Logger log = LoggerFactory.getLogger(VoiceSocketHandler.class);

	private static final Set<String> LANGUAGES = Set.of("kn-IN", "hi-IN", "en-IN");
	private static final int MAX_NAME = 20;
	private static final int MAX_TEXT = 500;
	private static final int SEND_TIME_LIMIT_MS = 10_000;
	private static final int SEND_BUFFER_BYTES = 4 * 1024 * 1024;

	// Keys for the details we keep with each connection.
	private static final String PLAYER = "player";
	private static final String ROOM = "room";
	private static final String NAME = "name";
	private static final String LANGUAGE = "language";
	private static final String TRANSLATING = "translating";

	private final RoomRegistry rooms;
	private final JsonMapper json;
	private final VoiceTranslator translator;
	private final TextSafety safety;
	private final VoiceLimiter limiter;

	// Translating takes seconds, so each clip gets its own light thread.
	private final ExecutorService background = Executors.newVirtualThreadPerTaskExecutor();

	public VoiceSocketHandler(RoomRegistry rooms, JsonMapper json, VoiceTranslator translator, TextSafety safety,
			VoiceLimiter limiter) {
		this.rooms = rooms;
		this.json = json;
		this.translator = translator;
		this.safety = safety;
		this.limiter = limiter;
	}

	@PreDestroy
	void stopBackgroundWork() {
		background.shutdownNow();
	}

	@Override
	public void afterConnectionEstablished(WebSocketSession session) {
		// Two threads must not write to one connection at once. This wrapper queues them.
		session.getAttributes().put(PLAYER,
				new ConcurrentWebSocketSessionDecorator(session, SEND_TIME_LIMIT_MS, SEND_BUFFER_BYTES));
		session.getAttributes().put(TRANSLATING, new AtomicBoolean());
	}

	@Override
	protected void handleTextMessage(WebSocketSession session, TextMessage message) {
		WebSocketSession player = player(session);
		Incoming incoming;
		try {
			incoming = json.readValue(message.getPayload(), Incoming.class);
		}
		catch (JacksonException e) {
			sendError(player, "That message could not be read.");
			return;
		}
		if (incoming == null || incoming.type() == null) {
			sendError(player, "That message has no type.");
			return;
		}
		switch (incoming.type()) {
			case "join" -> join(player, incoming);
			case "text" -> passOnText(player, incoming);
			case "leave" -> leave(player);
			case "ping" -> {
				// Nothing to do: the page sends this only to keep the connection open.
			}
			default -> sendError(player, "Unknown message type.");
		}
	}

	@Override
	protected void handleBinaryMessage(WebSocketSession session, BinaryMessage message) {
		WebSocketSession player = player(session);
		String room = detail(player, ROOM);
		if (room == null) {
			sendVoiceFailed(player, "Join a room first.");
			return;
		}
		WebSocketSession partner = rooms.others(room, player).stream().findFirst().orElse(null);
		if (partner == null) {
			sendVoiceFailed(player, "Nobody else is here yet.");
			return;
		}
		// One clip at a time. compareAndSet checks and sets the flag in a single step.
		AtomicBoolean translating = (AtomicBoolean) player.getAttributes().get(TRANSLATING);
		if (!translating.compareAndSet(false, true)) {
			sendError(player, "Your last message is still being translated.");
			return;
		}
		try {
			limiter.use(player.getId());
		}
		catch (VoiceException e) {
			translating.set(false);
			sendVoiceFailed(player, e.getMessage());
			return;
		}

		byte[] bytes = new byte[message.getPayload().remaining()];
		message.getPayload().get(bytes);
		send(partner, Map.of("type", "partner-translating"));
		background.execute(() -> handleClip(player, partner, room, bytes));
	}

	@Override
	public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
		WebSocketSession player = player(session);
		limiter.forget(player.getId());
		leave(player);
	}

	/**
	 * Runs when the page says "leave", and again when the connection closes.
	 * The host can report a closed connection 10 seconds late, so we don't rely on that alone.
	 */
	private void leave(WebSocketSession player) {
		// Taking the room out means the second call finds nothing to do.
		String room = (String) player.getAttributes().remove(ROOM);
		if (room == null) {
			return;
		}
		rooms.leave(room, player);
		for (WebSocketSession other : rooms.others(room, player)) {
			send(other, Map.of("type", "partner-left"));
		}
	}

	private void join(WebSocketSession player, Incoming incoming) {
		String room = clean(incoming.room());
		String name = clean(incoming.name());
		if (detail(player, ROOM) != null) {
			sendError(player, "You are already in a room.");
			return;
		}
		if (!room.matches("[A-Za-z0-9-]{1,30}")) {
			sendError(player, "Use 1-30 letters, numbers or dashes for the room.");
			return;
		}
		if (name.isEmpty() || name.length() > MAX_NAME) {
			sendError(player, "Use a name of 1-" + MAX_NAME + " characters.");
			return;
		}
		if (incoming.language() == null || !LANGUAGES.contains(incoming.language())) {
			sendError(player, "Choose Kannada, Hindi or English.");
			return;
		}

		// Save these before joining, so a partner never sees a player without a name.
		player.getAttributes().put(NAME, name);
		player.getAttributes().put(LANGUAGE, incoming.language());
		if (!rooms.join(room, player)) {
			sendError(player, "This room already has 2 people.");
			return;
		}
		player.getAttributes().put(ROOM, room);

		send(player, Map.of("type", "joined", "room", room));
		for (WebSocketSession other : rooms.others(room, player)) {
			sendPartner(player, other);
			sendPartner(other, player);
		}
	}

	private void passOnText(WebSocketSession player, Incoming incoming) {
		String room = detail(player, ROOM);
		String text = clean(incoming.text());
		if (room == null) {
			sendError(player, "Join a room first.");
			return;
		}
		if (text.isEmpty() || text.length() > MAX_TEXT) {
			sendError(player, "Messages must be 1-" + MAX_TEXT + " characters.");
			return;
		}
		if (safety.isAbusive(text)) {
			sendError(player, "That message was not delivered because it may be abusive.");
			return;
		}
		for (WebSocketSession other : rooms.others(room, player)) {
			send(other, Map.of("type", "text", "from", detail(player, NAME), "text", text));
		}
	}

	/** Runs the steps one by one and tells both players how it ended. */
	private void handleClip(WebSocketSession player, WebSocketSession partner, String room, byte[] bytes) {
		String problem = null;
		try {
			passOnVoice(player, partner, room, AudioClip.fromBrowser(bytes));
		}
		catch (VoiceException e) {
			problem = e.getMessage();
		}
		catch (RuntimeException e) {
			log.error("Voice message failed", e);
			problem = "Something went wrong. Please try again.";
		}
		// Allow the next clip before telling the player, so a quick reply is not refused.
		((AtomicBoolean) player.getAttributes().get(TRANSLATING)).set(false);
		send(partner, Map.of("type", "partner-idle"));
		if (problem == null) {
			send(player, Map.of("type", "voice-done"));
		}
		else {
			sendVoiceFailed(player, problem);
		}
	}

	/** Sends each part as soon as it is ready. The id tells the page which message a part belongs to. */
	private void passOnVoice(WebSocketSession player, WebSocketSession partner, String room, AudioClip realVoice) {
		String id = UUID.randomUUID().toString();
		String from = detail(player, LANGUAGE);
		String to = detail(partner, LANGUAGE);

		String original = translator.understand(realVoice, from);
		checkStillHere(player, partner, room);
		send(partner, Map.of("type", "voice", "id", id, "from", detail(player, NAME), "language", from,
				"original", original, "realVoice", dataUrl(realVoice)));
		send(player, Map.of("type", "voice-sent", "id", id, "original", original));
		if (from.equals(to)) {
			return;
		}

		String translated = translator.translate(original, from, to);
		checkStillHere(player, partner, room);
		Map<String, String> text = Map.of("type", "voice-translated", "id", id, "translated", translated);
		send(partner, text);
		send(player, text);

		AudioClip spoken = translator.speak(translated, to);
		checkStillHere(player, partner, room);
		send(partner, Map.of("type", "voice-spoken", "id", id, "translatedVoice", dataUrl(spoken)));
	}

	/** Someone may have left while we waited for Sarvam. */
	private void checkStillHere(WebSocketSession player, WebSocketSession partner, String room) {
		if (!rooms.others(room, player).contains(partner)) {
			throw new VoiceException("Your partner left before the message arrived.");
		}
	}

	private void sendVoiceFailed(WebSocketSession to, String message) {
		send(to, Map.of("type", "voice-failed", "message", message));
	}

	/** Tells one player who the other one is. */
	private void sendPartner(WebSocketSession to, WebSocketSession partner) {
		send(to, Map.of("type", "partner", "name", detail(partner, NAME), "language", detail(partner, LANGUAGE)));
	}

	private void sendError(WebSocketSession to, String message) {
		send(to, Map.of("type", "error", "message", message));
	}

	private void send(WebSocketSession to, Map<String, String> message) {
		try {
			to.sendMessage(new TextMessage(json.writeValueAsString(message)));
		}
		catch (IOException | RuntimeException e) {
			// One broken connection must not stop the other player.
			log.warn("Could not send '{}' to connection {}: {}", message.get("type"), to.getId(), e.toString());
		}
	}

	private static WebSocketSession player(WebSocketSession session) {
		return (WebSocketSession) session.getAttributes().get(PLAYER);
	}

	private static String detail(WebSocketSession player, String key) {
		return (String) player.getAttributes().get(key);
	}

	/** Packs audio into text that a browser can play directly. */
	private static String dataUrl(AudioClip clip) {
		return "data:" + clip.mimeType() + ";base64," + Base64.getEncoder().encodeToString(clip.bytes());
	}

	private static String clean(String value) {
		return value == null ? "" : value.strip();
	}
}
