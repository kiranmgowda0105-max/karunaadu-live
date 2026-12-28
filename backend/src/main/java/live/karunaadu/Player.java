package live.karunaadu;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * One person in the city. Only City changes these fields, one thread at a time.
 * The player outlives a lost connection for a few seconds, so a phone can come back.
 */
class Player {

	/** Where the player is and what they are doing. Only the newest one is kept. */
	record Spot(double x, double z, double heading, double speed, String mode, String vehicle) {
	}

	private static final int MAX_MISSED = 20;

	/** Public: other players see this. */
	final String id;
	/** Secret: proves that a returning connection is the same player. */
	final String ticket;
	/** Secret: stays the same for one browser, for daily limits and blocks. */
	final String device;
	final String room;
	final String name;
	/** Players can change it at any time. Their messages are handled by other threads. */
	volatile String language;
	final int look;

	Spot spot;
	boolean moved;

	/** Null while the player's connection is lost. */
	Connection connection;
	Instant awaySince;
	private final List<String> missed = new ArrayList<>();

	/** The person they are talking to. Always set on both people, or on neither. */
	Player partner;
	/** The lesson of this talk, or null. Always the same one on both people. */
	Lesson lesson;
	/** Stamps and Guru points. The player's browser keeps them between visits, see ScoreCard. */
	final Map<String, Integer> rewards;
	/** The person at the other end of an unanswered request. */
	Player pending;
	boolean iAsked;
	Instant askedAt;

	/** One voice clip at a time. */
	final AtomicBoolean translating = new AtomicBoolean();

	Player(String id, String ticket, String device, String room, String name, String language, int look, Spot spot,
			Map<String, Integer> rewards) {
		this.id = id;
		this.ticket = ticket;
		this.device = device;
		this.room = room;
		this.name = name;
		this.language = language;
		this.look = look;
		this.spot = spot;
		this.rewards = rewards;
	}

	boolean isBusy() {
		return partner != null || pending != null;
	}

	/** Sends now, or keeps the message until the player is back. */
	void send(String message) {
		if (connection != null) {
			connection.send(message);
		}
		else if (missed.size() < MAX_MISSED) {
			missed.add(message);
		}
	}

	void sendMissed() {
		missed.forEach(connection::send);
		missed.clear();
	}

	/** What the others may know. Never the ticket or device. */
	Map<String, Object> card() {
		return Map.of("id", id, "name", name, "language", language, "look", look, "busy", isBusy(), "away",
				connection == null, "spot", spotList());
	}

	/** A short list instead of named fields, because this is sent 10 times a second. */
	List<Object> spotList() {
		return List.of(id, spot.x(), spot.z(), spot.heading(), spot.speed(), spot.mode(),
				spot.vehicle() == null ? "" : spot.vehicle());
	}
}
