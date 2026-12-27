package live.karunaadu;

import java.io.IOException;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/** Receives each player's messages and passes them to the other person in the room. */
@Component
public class VoiceSocketHandler extends TextWebSocketHandler {

	/** What a browser may send. Fields that a message type doesn't use are null. */
	record Incoming(String type, String room, String name, String language, String text) {
	}

	private static final Logger log = LoggerFactory.getLogger(VoiceSocketHandler.class);

	private static final Set<String> LANGUAGES = Set.of("kn-IN", "hi-IN", "en-IN");
	private static final int MAX_NAME = 20;
	private static final int MAX_TEXT = 500;
	private static final int SEND_TIME_LIMIT_MS = 10_000;
	private static final int SEND_BUFFER_BYTES = 2 * 1024 * 1024;

	// Keys for the details we keep with each connection.
	private static final String PLAYER = "player";
	private static final String ROOM = "room";
	private static final String NAME = "name";
	private static final String LANGUAGE = "language";

	private final RoomRegistry rooms;
	private final JsonMapper json;

	public VoiceSocketHandler(RoomRegistry rooms, JsonMapper json) {
		this.rooms = rooms;
		this.json = json;
	}

	@Override
	public void afterConnectionEstablished(WebSocketSession session) {
		// Two threads must not write to one connection at once. This wrapper queues them.
		session.getAttributes().put(PLAYER,
				new ConcurrentWebSocketSessionDecorator(session, SEND_TIME_LIMIT_MS, SEND_BUFFER_BYTES));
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
			default -> sendError(player, "Unknown message type.");
		}
	}

	@Override
	public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
		WebSocketSession player = player(session);
		String room = detail(player, ROOM);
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
		for (WebSocketSession other : rooms.others(room, player)) {
			send(other, Map.of("type", "text", "from", detail(player, NAME), "text", text));
		}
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

	private static String clean(String value) {
		return value == null ? "" : value.strip();
	}
}
