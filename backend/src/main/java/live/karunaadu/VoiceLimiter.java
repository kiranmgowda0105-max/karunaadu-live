package live.karunaadu;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Limits voice messages, because each one costs Sarvam credit.
 * The counts are in memory, so they start again when the server restarts.
 */
@Component
public class VoiceLimiter {

	private static final Duration WINDOW = Duration.ofMinutes(1);
	private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");

	private final int perPlayer;
	private final int perMinute;
	private final int perDay;
	private final int perPlayerPerDay;
	private final Clock clock;

	private final Map<String, Deque<Instant>> byPlayer = new HashMap<>();
	private final Deque<Instant> everyone = new ArrayDeque<>();
	private LocalDate today;
	private int usedToday;
	private final Map<String, Integer> usedTodayByPlayer = new HashMap<>();

	@Autowired
	public VoiceLimiter(@Value("${voice.limit.per-player-per-minute}") int perPlayer,
			@Value("${voice.limit.per-minute}") int perMinute, @Value("${voice.limit.per-day}") int perDay,
			@Value("${voice.limit.per-player-per-day}") int perPlayerPerDay) {
		this(perPlayer, perMinute, perDay, perPlayerPerDay, Clock.system(INDIA));
	}

	VoiceLimiter(int perPlayer, int perMinute, int perDay, int perPlayerPerDay, Clock clock) {
		this.perPlayer = perPlayer;
		this.perMinute = perMinute;
		this.perDay = perDay;
		this.perPlayerPerDay = perPlayerPerDay;
		this.clock = clock;
	}

	/** Counts one voice message, or throws if a limit has been reached. */
	public synchronized void use(String playerId) {
		LocalDate date = LocalDate.now(clock);
		if (!date.equals(today)) {
			today = date;
			usedToday = 0;
			usedTodayByPlayer.clear();
		}
		Instant now = clock.instant();
		Deque<Instant> player = byPlayer.computeIfAbsent(playerId, id -> new ArrayDeque<>());
		forgetOld(player, now);
		forgetOld(everyone, now);

		if (usedToday >= perDay) {
			throw new VoiceException("Today's voice messages are used up. You can still type.");
		}
		if (usedTodayByPlayer.getOrDefault(playerId, 0) >= perPlayerPerDay) {
			throw new VoiceException("You have used your " + perPlayerPerDay + " messages for today. Come back tomorrow!");
		}
		if (player.size() >= perPlayer) {
			throw new VoiceException("You're sending voice messages very fast. Wait a moment.");
		}
		if (everyone.size() >= perMinute) {
			throw new VoiceException("Too many people are talking right now. Try again in a moment.");
		}
		player.addLast(now);
		everyone.addLast(now);
		usedToday++;
		usedTodayByPlayer.merge(playerId, 1, Integer::sum);
	}

	/** Called when a player disconnects, so old players don't pile up in memory. Daily counts stay. */
	public synchronized void forget(String playerId) {
		byPlayer.remove(playerId);
	}

	/** Drops messages older than one minute from the front of the list. */
	private static void forgetOld(Deque<Instant> times, Instant now) {
		while (!times.isEmpty() && !times.getFirst().isAfter(now.minus(WINDOW))) {
			times.removeFirst();
		}
	}
}
