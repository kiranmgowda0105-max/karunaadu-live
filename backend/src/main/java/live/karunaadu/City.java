package live.karunaadu;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import jakarta.annotation.PreDestroy;
import tools.jackson.databind.json.JsonMapper;

/**
 * The live city: who is in each room, where they are, and who is talking to whom.
 *
 * Messages arrive on many threads, so every method that touches players is synchronized:
 * only one can run at a time. Nothing in here waits for the network, so that stays fast.
 */
@Component
public class City {

	/** Everything a browser sends to enter the city. */
	record Entry(String ticket, String device, String room, String name, String language, int look, Player.Spot spot,
			String card) {
	}

	private static final Logger log = LoggerFactory.getLogger(City.class);
	private static final int MAX_PLAYERS = 20;
	private static final int MOVES_EVERY_MS = 100;
	/** The page offers the mic within 8 metres. A little more is allowed because both may be moving. */
	private static final double ASK_DISTANCE = 14;
	private static final long MAX_SILENCE_MS = 40_000;
	/** For the local, for each phrase that the newcomer learned from them. */
	private static final int GURU_POINTS = 10;
	/** For the newcomer, for each phrase that was right on the first try. */
	private static final int KANNADA_POINTS = 20;
	private static final int MOST_REWARDS = 9999;

	private final JsonMapper json;
	private final ScoreCard cards;
	private final Duration awayTime;
	private final Duration answerTime;

	/** Room code -> player id -> player. */
	private final Map<String, Map<String, Player>> rooms = new HashMap<>();
	/** Room code -> the vehicles that were taken there. */
	private final Map<String, Vehicles> vehicles = new HashMap<>();
	/** Who has blocked whom, by device, until the server restarts. */
	private final Map<String, Set<String>> blocks = new HashMap<>();
	private int lastId;

	private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor();

	public City(JsonMapper json, ScoreCard cards, @Value("${city.away-ms}") long awayMs,
			@Value("${city.answer-ms}") long answerMs) {
		this.json = json;
		this.cards = cards;
		this.awayTime = Duration.ofMillis(awayMs);
		this.answerTime = Duration.ofMillis(answerMs);
		timer.scheduleAtFixedRate(() -> safely(this::sendMoves), MOVES_EVERY_MS, MOVES_EVERY_MS, TimeUnit.MILLISECONDS);
		timer.scheduleAtFixedRate(() -> safely(this::tidyUp), 500, 500, TimeUnit.MILLISECONDS);
	}

	@PreDestroy
	void stop() {
		timer.shutdownNow();
	}

	// ---- Coming and going ----

	/** Adds a new player, or gives a returning one their place back. Throws if they can't come in. */
	synchronized Player join(Connection connection, Entry entry) {
		Map<String, Player> room = rooms.computeIfAbsent(entry.room(), code -> new HashMap<>());
		Player back = room.values().stream().filter(p -> p.ticket.equals(entry.ticket())).findFirst().orElse(null);
		if (back != null) {
			return comeBack(back, connection, entry);
		}
		if (room.size() >= MAX_PLAYERS) {
			throw new VoiceException("This room is full. Try another room code.");
		}
		Player player = new Player(String.valueOf(++lastId), entry.ticket(), entry.device(), entry.room(), entry.name(),
				entry.language(), entry.look(), entry.spot(), cards.read(entry.card()));
		player.connection = connection;
		room.put(player.id, player);
		welcome(player);
		tellOthers(player, Map.of("type", "player", "player", player.card()));
		return player;
	}

	private Player comeBack(Player player, Connection connection, Entry entry) {
		if (player.connection != null) {
			player.connection.close(); // The server had not noticed yet that the old line was dead.
		}
		player.connection = connection;
		player.awaySince = null;
		player.spot = entry.spot();
		player.language = entry.language();
		welcome(player);
		player.sendMissed();
		tellAboutChange(player);
		return player;
	}

	/** The full picture, so a returning phone is never out of date. */
	private void welcome(Player player) {
		List<Object> others = new ArrayList<>();
		rooms.get(player.room).values().stream().filter(p -> p != player).forEach(p -> others.add(p.card()));
		Map<String, Object> message = new HashMap<>(Map.of("type", "joined", "you", player.id, "players", others,
				"rewards", player.rewards, "vehicles", vehiclesOf(player).cards()));
		if (player.partner != null) {
			message.put("talkingTo", player.partner.id);
		}
		if (player.pending != null) {
			message.put(player.iAsked ? "asking" : "askedBy", player.pending.id);
		}
		player.connection.send(write(message));
		if (player.lesson != null) {
			player.connection.send(write(player.lesson.card()));
		}
	}

	/** From now on this player hears and reads everything in another language. */
	synchronized void changeLanguage(Player player, String language) {
		player.language = language;
		tellAboutChange(player);
	}

	/** The connection closed. Keep the player's place for a while in case it was only a bad network. */
	synchronized void lost(Player player, Connection connection) {
		if (player.connection != connection) {
			return; // They have already come back on a new connection.
		}
		player.connection = null;
		player.awaySince = Instant.now();
		tellAboutChange(player);
	}

	/** The player pressed Leave, or has been away too long. */
	synchronized void leave(Player player) {
		Map<String, Player> room = rooms.get(player.room);
		if (room == null || room.remove(player.id) == null) {
			return;
		}
		endRequest(player, player.name + " left.");
		endTalk(player, player.name + " left.");
		leaveVehicle(player, player.spot.x(), player.spot.z(), player.spot.heading());
		tellOthers(player, Map.of("type", "player-left", "id", player.id));
		if (room.isEmpty()) {
			rooms.remove(player.room);
			vehicles.remove(player.room);
		}
	}

	// ---- Moving ----

	synchronized void move(Player player, Player.Spot spot) {
		player.spot = spot;
		player.moved = true;
	}

	/** Runs 10 times a second. Puts everyone who moved into one message, instead of one message each. */
	private synchronized void sendMoves() {
		for (Map<String, Player> room : rooms.values()) {
			List<Object> spots = new ArrayList<>();
			for (Player player : room.values()) {
				if (player.moved) {
					spots.add(player.spotList());
					player.moved = false;
				}
			}
			if (spots.isEmpty()) {
				continue;
			}
			String message = write(Map.of("type", "moves", "spots", spots));
			for (Player player : room.values()) {
				if (player.connection != null) {
					player.connection.sendMoves(message);
				}
			}
		}
	}

	// ---- Vehicles ----

	/** The first player to ask gets it. Everyone in the room is told who that was. */
	synchronized void take(Player player, Vehicles.Claim claim) {
		Vehicles list = vehiclesOf(player);
		Vehicles.Vehicle old = list.drivenBy(player);
		Vehicles.Vehicle taken;
		try {
			taken = list.take(player, claim);
		}
		catch (VoiceException e) {
			player.send(write(Map.of("type", "take-refused", "id", claim.id(), "message", e.getMessage())));
			return;
		}
		if (old != null && old != taken) {
			old.driver = null;
			tellRoom(player, Map.of("type", "vehicle", "vehicle", old.card()));
		}
		tellRoom(player, Map.of("type", "vehicle", "vehicle", taken.card()));
		String forgotten = list.forgetOne();
		if (forgotten != null) {
			tellRoom(player, Map.of("type", "vehicle-gone", "id", forgotten));
		}
	}

	/** The player got out. The vehicle stays there, and anyone may take it. */
	synchronized void leaveVehicle(Player player, double x, double z, double heading) {
		Vehicles.Vehicle vehicle = vehiclesOf(player).drivenBy(player);
		if (vehicle == null) {
			return;
		}
		vehicle.driver = null;
		vehicle.moveTo(x, z, heading);
		tellRoom(player, Map.of("type", "vehicle", "vehicle", vehicle.card()));
	}

	private Vehicles vehiclesOf(Player player) {
		return vehicles.computeIfAbsent(player.room, code -> new Vehicles());
	}

	// ---- Asking and talking ----

	/** Returns nothing: both players are told what happened. Throws if the request is not allowed. */
	synchronized void ask(Player player, String otherId) {
		Player other = find(player, otherId);
		if (player.isBusy()) {
			throw new VoiceException("Finish your other talk first.");
		}
		if (other == null || other.isBusy() || other.connection == null || isBlocked(player, other)) {
			throw new VoiceException("They can't talk right now.");
		}
		if (Math.hypot(player.spot.x() - other.spot.x(), player.spot.z() - other.spot.z()) > ASK_DISTANCE) {
			throw new VoiceException("Go closer to them first.");
		}
		player.pending = other;
		other.pending = player;
		player.iAsked = true;
		other.iAsked = false;
		player.askedAt = other.askedAt = Instant.now();
		player.send(write(Map.of("type", "asking", "id", other.id)));
		other.send(write(Map.of("type", "asked", "id", player.id)));
		tellAboutChange(player);
		tellAboutChange(other);
	}

	/** Only the person who was asked can answer. */
	synchronized void answer(Player player, boolean yes) {
		Player asker = player.pending;
		if (asker == null || player.iAsked) {
			return; // Too late: the request has already ended.
		}
		if (!yes) {
			endRequest(player, player.name + " can't talk right now.");
			return;
		}
		player.pending = asker.pending = null;
		player.partner = asker;
		asker.partner = player;
		player.send(write(Map.of("type", "talk-started", "id", asker.id)));
		asker.send(write(Map.of("type", "talk-started", "id", player.id)));
	}

	/** Stops a talk or a request, whichever there is. */
	synchronized void end(Player player) {
		endRequest(player, player.name + " cancelled.");
		endTalk(player, player.name + " ended the talk.");
	}

	/** Neither person can ask the other again. The blocked person is not told why. */
	synchronized void block(Player player, String otherId, boolean report) {
		Player other = find(player, otherId);
		if (other == null) {
			return;
		}
		if (player.partner == other || player.pending == other) {
			end(player);
		}
		blocks.computeIfAbsent(blockKey(player, other), key -> new HashSet<>()).add(blockKey(other, player));
		if (report) {
			// No audio and no words are kept, only who reported whom.
			log.warn("REPORT in room {}: player {} reported player {}", player.room, player.id, other.id);
		}
		player.send(write(Map.of("type", "blocked", "id", other.id)));
	}

	synchronized Player partnerOf(Player player) {
		return player.partner;
	}

	/** Sends to someone, but only while the two are still talking. */
	synchronized void sendInTalk(Player from, Player to, Player receiver, Map<String, Object> message) {
		if (from.partner != to) {
			throw new VoiceException("The talk ended before the message arrived.");
		}
		receiver.send(write(message));
	}

	synchronized void tell(Player player, Map<String, Object> message) {
		player.send(write(message));
	}

	// ---- Learning from a local ----

	/** Either person may start it. The one who speaks Kannada is the teacher. */
	synchronized void startLesson(Player player) {
		Player other = player.partner;
		if (other == null) {
			throw new VoiceException("Connect with someone first.");
		}
		if (runningLesson(player) != null) {
			return; // Both pressed the button at the same moment.
		}
		boolean iTeach = player.language.equals(Languages.KANNADA);
		if (iTeach == other.language.equals(Languages.KANNADA)) {
			throw new VoiceException("A lesson needs one person who speaks Kannada and one who is learning it.");
		}
		player.lesson = other.lesson = iTeach ? new Lesson(player, other) : new Lesson(other, player);
		tellBoth(player.lesson, player.lesson.card());
	}

	synchronized void stopLesson(Player player) {
		Lesson lesson = player.lesson;
		if (lesson != null) {
			lesson.teacher.lesson = lesson.learner.lesson = null;
			tellBoth(lesson, Map.of("type", "lesson-ended"));
		}
	}

	/** Null when there is no lesson, or when it is finished. */
	synchronized Lesson runningLesson(Player player) {
		return player.lesson == null || player.lesson.stage() == Lesson.Stage.DONE ? null : player.lesson;
	}

	/** The newcomer hears the local's real voice. */
	synchronized void taught(Lesson lesson, int phrase, String voice) {
		checkRunning(lesson);
		lesson.taught(phrase);
		tellBoth(lesson, lesson.card());
		lesson.learner.send(write(Map.of("type", "lesson-voice", "voice", voice)));
	}

	synchronized void tellMeaning(Lesson lesson, String voice) {
		checkRunning(lesson);
		lesson.learner.send(write(Map.of("type", "lesson-meaning", "voice", voice)));
	}

	/** The local hears the newcomer's try, and sees which words were heard. */
	synchronized void repeated(Lesson lesson, int phrase, String words, boolean match, String voice) {
		checkRunning(lesson);
		lesson.repeated(phrase, words, match);
		tellBoth(lesson, lesson.card());
		lesson.teacher.send(write(Map.of("type", "lesson-voice", "voice", voice)));
	}

	/** Only the teacher may judge. The stamp and points are given here, by the server, and only once. */
	synchronized void judge(Player player, boolean correct) {
		Lesson lesson = runningLesson(player);
		if (lesson == null || lesson.teacher != player) {
			throw new VoiceException("Only the teacher can decide that.");
		}
		Lesson.Result result = lesson.judge(correct);
		if (result != Lesson.Result.NOTHING) {
			reward(lesson.teacher, "guru", GURU_POINTS);
		}
		if (result == Lesson.Result.LEARNED_AT_ONCE) {
			reward(lesson.learner, "kannada", KANNADA_POINTS);
		}
		if (lesson.stage() == Lesson.Stage.DONE) {
			reward(lesson.learner, "stamps", 1);
		}
		tellBoth(lesson, lesson.card());
	}

	private void reward(Player player, String kind, int more) {
		player.rewards.merge(kind, more, (old, plus) -> Math.min(MOST_REWARDS, old + plus));
		player.send(write(Map.of("type", "rewards", "rewards", player.rewards, "card", cards.write(player.rewards))));
	}

	private void checkRunning(Lesson lesson) {
		if (lesson.teacher.lesson != lesson) {
			throw new VoiceException("The lesson has ended.");
		}
	}

	private void tellBoth(Lesson lesson, Map<String, Object> message) {
		String text = write(message);
		lesson.teacher.send(text);
		lesson.learner.send(text);
	}

	private void endRequest(Player player, String reason) {
		Player other = player.pending;
		if (other == null) {
			return;
		}
		player.pending = other.pending = null;
		for (Player each : List.of(player, other)) {
			each.send(write(Map.of("type", "ask-ended", "reason", each == other ? reason : "")));
			tellAboutChange(each);
		}
	}

	private void endTalk(Player player, String reason) {
		Player other = player.partner;
		if (other == null) {
			return;
		}
		player.partner = other.partner = null;
		player.lesson = other.lesson = null;
		for (Player each : List.of(player, other)) {
			each.send(write(Map.of("type", "talk-ended", "reason", each == other ? reason : "")));
			tellAboutChange(each);
		}
	}

	/** Removes players who never came back, and requests nobody answered. */
	private synchronized void tidyUp() {
		Instant now = Instant.now();
		List<Player> everyone = rooms.values().stream().flatMap(room -> room.values().stream()).toList();
		for (Player player : everyone) {
			if (player.connection != null && player.connection.isSilentFor(MAX_SILENCE_MS)) {
				player.connection.close();
				lost(player, player.connection);
			}
			else if (player.awaySince != null && player.awaySince.plus(awayTime).isBefore(now)) {
				leave(player);
			}
			else if (player.pending != null && player.iAsked && player.askedAt.plus(answerTime).isBefore(now)) {
				Player other = player.pending;
				endRequest(other, other.name + " didn't answer.");
			}
		}
	}

	// ---- Small helpers ----

	private Player find(Player player, String otherId) {
		Map<String, Player> room = rooms.getOrDefault(player.room, Map.of());
		Player other = otherId == null ? null : room.get(otherId);
		return other == player ? null : other;
	}

	private boolean isBlocked(Player a, Player b) {
		return blocks.getOrDefault(blockKey(a, b), Set.of()).contains(blockKey(b, a))
				|| blocks.getOrDefault(blockKey(b, a), Set.of()).contains(blockKey(a, b));
	}

	/** Two tabs of one browser share a device, so there the ticket tells them apart. */
	private static String blockKey(Player player, Player other) {
		return player.device.equals(other.device) ? player.ticket : player.device;
	}

	private void tellAboutChange(Player player) {
		tellOthers(player, Map.of("type", "player", "player", player.card()));
	}

	private void tellOthers(Player player, Map<String, Object> message) {
		String text = write(message);
		for (Player other : rooms.getOrDefault(player.room, Map.of()).values()) {
			// Someone who is away gets the full picture when they return.
			if (other != player && other.connection != null) {
				other.connection.send(text);
			}
		}
	}

	/** To everyone in the room, the player too. Those who are away get it all again when they return. */
	private void tellRoom(Player player, Map<String, Object> message) {
		tellOthers(player, message);
		if (player.connection != null) {
			player.connection.send(write(message));
		}
	}

	private String write(Map<String, Object> message) {
		return json.writeValueAsString(message);
	}

	/** An error in a repeating job would silently stop it for good, so catch everything. */
	private static void safely(Runnable job) {
		try {
			job.run();
		}
		catch (RuntimeException e) {
			log.error("A repeating job failed", e);
		}
	}
}
