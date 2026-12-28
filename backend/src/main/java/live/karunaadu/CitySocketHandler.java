package live.karunaadu;

import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Component;
import org.springframework.web.socket.BinaryMessage;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.AbstractWebSocketHandler;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * The front desk of the live city. It reads each message, checks it, and calls City or CityTalk.
 * Text messages carry JSON. A binary message is one recorded voice clip.
 */
@Component
public class CitySocketHandler extends AbstractWebSocketHandler {

	/** What a browser may send. Fields that a message type doesn't use are null. */
	record Incoming(String type, String ticket, String device, String room, String name, String language, Integer look,
			Double x, Double z, Double heading, Double speed, String mode, String vehicle, String id, Boolean yes,
			String text, String card, Integer paint) {
	}

	private static final Set<String> VEHICLES = Set.of("auto", "scooter", "bike", "cycle", "car", "van", "bus");
	private static final int LOOKS = 4;
	private static final int MAX_NAME = 20;
	private static final int MAX_TEXT = 300;
	private static final double MAX_COORDINATE = 20_000;

	private static final String CONNECTION = "connection";
	private static final String PLAYER = "player";

	private final JsonMapper json;
	private final City city;
	private final CityTalk talk;
	private final LessonTalk lessons;
	private final TextSafety safety;

	public CitySocketHandler(JsonMapper json, City city, CityTalk talk, LessonTalk lessons, TextSafety safety) {
		this.json = json;
		this.city = city;
		this.talk = talk;
		this.lessons = lessons;
		this.safety = safety;
	}

	@Override
	public void afterConnectionEstablished(WebSocketSession session) {
		session.getAttributes().put(CONNECTION, new Connection(session));
	}

	@Override
	protected void handleTextMessage(WebSocketSession session, TextMessage message) {
		Connection connection = (Connection) session.getAttributes().get(CONNECTION);
		connection.heard();
		try {
			Incoming incoming = json.readValue(message.getPayload(), Incoming.class);
			if (incoming == null || incoming.type() == null) {
				throw new VoiceException("That message has no type.");
			}
			handle(session, connection, incoming);
		}
		catch (JacksonException e) {
			error(connection, "That message could not be read.");
		}
		catch (VoiceException e) {
			error(connection, e.getMessage());
		}
	}

	private void handle(WebSocketSession session, Connection connection, Incoming in) {
		if (in.type().equals("ping")) {
			connection.send("{\"type\":\"pong\"}"); // Lets the page notice a dead network quickly.
			return;
		}
		Player player = (Player) session.getAttributes().get(PLAYER);
		if (in.type().equals("join")) {
			if (player != null) {
				throw new VoiceException("You are already in the city.");
			}
			session.getAttributes().put(PLAYER, city.join(connection, entry(in)));
			return;
		}
		if (player == null) {
			throw new VoiceException("Join a room first.");
		}
		switch (in.type()) {
			case "move" -> city.move(player, spot(in));
			case "take" -> city.take(player, claim(in));
			case "park" -> city.leaveVehicle(player, number(in.x(), MAX_COORDINATE), number(in.z(), MAX_COORDINATE),
					number(in.heading(), 1000));
			case "ask" -> city.ask(player, in.id());
			case "answer" -> city.answer(player, Boolean.TRUE.equals(in.yes()));
			case "end" -> city.end(player);
			case "lesson" -> city.startLesson(player);
			case "judge" -> city.judge(player, Boolean.TRUE.equals(in.yes()));
			case "stop-lesson" -> city.stopLesson(player);
			case "block" -> city.block(player, in.id(), false);
			case "report" -> city.block(player, in.id(), true);
			case "say" -> talk.text(player, checkedText(in.text()));
			case "language" -> {
				if (!Languages.has(in.language())) {
					throw new VoiceException("Choose your language first.");
				}
				city.changeLanguage(player, in.language());
			}
			case "leave" -> {
				session.getAttributes().remove(PLAYER);
				city.leave(player);
			}
			default -> throw new VoiceException("Unknown message type.");
		}
	}

	@Override
	protected void handleBinaryMessage(WebSocketSession session, BinaryMessage message) {
		Player player = (Player) session.getAttributes().get(PLAYER);
		if (player == null) {
			error((Connection) session.getAttributes().get(CONNECTION), "Join a room first.");
			return;
		}
		byte[] bytes = new byte[message.getPayload().remaining()];
		message.getPayload().get(bytes);
		if (!lessons.voice(player, bytes)) {
			talk.voice(player, bytes);
		}
	}

	@Override
	public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
		Connection connection = (Connection) session.getAttributes().get(CONNECTION);
		if (connection == null) {
			return;
		}
		connection.close();
		if (session.getAttributes().get(PLAYER) instanceof Player player) {
			city.lost(player, connection);
		}
	}

	private City.Entry entry(Incoming in) {
		String name = clean(in.name());
		String room = clean(in.room()).toLowerCase();
		if (!room.matches("[a-z0-9-]{1,30}")) {
			throw new VoiceException("Use 1-30 letters, numbers or dashes for the room code.");
		}
		if (name.isEmpty() || name.length() > MAX_NAME) {
			throw new VoiceException("Use a name of 1-" + MAX_NAME + " characters.");
		}
		if (safety.isAbusive(name)) {
			throw new VoiceException("Please choose a different name.");
		}
		if (!Languages.has(in.language())) {
			throw new VoiceException("Choose your language first.");
		}
		int look = in.look() == null ? 0 : Math.floorMod(in.look(), LOOKS);
		return new City.Entry(secret(in.ticket()), secret(in.device()), room, name, in.language(), look, spot(in),
				in.card());
	}

	/** Never trust numbers from a browser: one broken value would break everyone's screen. */
	private static Player.Spot spot(Incoming in) {
		boolean driving = "driving".equals(in.mode());
		if (driving && (in.vehicle() == null || !VEHICLES.contains(in.vehicle()))) {
			throw new VoiceException("Unknown vehicle.");
		}
		return new Player.Spot(number(in.x(), MAX_COORDINATE), number(in.z(), MAX_COORDINATE), number(in.heading(), 10),
				number(in.speed(), 60), driving ? "driving" : "walking", driving ? in.vehicle() : null);
	}

	private static Vehicles.Claim claim(Incoming in) {
		if (in.id() == null || !in.id().matches("[a-z0-9_-]{1,40}") || in.vehicle() == null
				|| !VEHICLES.contains(in.vehicle())) {
			throw new VoiceException("Unknown vehicle.");
		}
		int paint = in.paint() == null ? 0 : Math.floorMod(in.paint(), 12);
		return new Vehicles.Claim(in.id(), in.vehicle(), paint, number(in.x(), MAX_COORDINATE),
				number(in.z(), MAX_COORDINATE), number(in.heading(), 1000));
	}

	private static double number(Double value, double limit) {
		if (value == null || !Double.isFinite(value) || Math.abs(value) > limit) {
			throw new VoiceException("That position is not valid.");
		}
		return value;
	}

	private static String secret(String value) {
		if (value == null || !value.matches("[A-Za-z0-9-]{16,64}")) {
			throw new VoiceException("Please reload the page.");
		}
		return value;
	}

	private static String checkedText(String value) {
		String text = clean(value);
		if (text.isEmpty() || text.length() > MAX_TEXT) {
			throw new VoiceException("Messages must be 1-" + MAX_TEXT + " characters.");
		}
		return text;
	}

	private void error(Connection connection, String message) {
		connection.send(json.writeValueAsString(Map.of("type", "error", "message", message)));
	}

	private static String clean(String value) {
		return value == null ? "" : value.strip();
	}
}
