package live.karunaadu;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;

import org.junit.jupiter.api.Test;

class VoiceLimiterTests {

	/** A clock we can move forward by hand, so the tests don't have to wait. */
	private static class TestClock extends Clock {

		private Instant now = Instant.parse("2026-12-27T10:00:00Z");

		void move(Duration time) {
			now = now.plus(time);
		}

		@Override
		public Instant instant() {
			return now;
		}

		@Override
		public ZoneId getZone() {
			return ZoneId.of("Asia/Kolkata");
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}
	}

	private final TestClock clock = new TestClock();

	private static void assertRefused(VoiceLimiter limiter, String player, String messageStart) {
		VoiceException error = assertThrows(VoiceException.class, () -> limiter.use(player));
		assertTrue(error.getMessage().startsWith(messageStart), error.getMessage());
	}

	@Test
	void onePlayerMustSlowDownButOthersCanTalk() {
		VoiceLimiter limiter = new VoiceLimiter(2, 100, 100, 100, clock);
		limiter.use("asha");
		clock.move(Duration.ofSeconds(30));
		limiter.use("asha");
		assertRefused(limiter, "asha", "You're sending");
		assertDoesNotThrow(() -> limiter.use("ravi"));

		// The first message is now a minute old, so there is space for one more.
		clock.move(Duration.ofSeconds(30));
		limiter.use("asha");
		assertRefused(limiter, "asha", "You're sending");
	}

	@Test
	void everyoneSharesTheMinuteLimit() {
		VoiceLimiter limiter = new VoiceLimiter(10, 2, 100, 100, clock);
		limiter.use("asha");
		limiter.use("ravi");
		assertRefused(limiter, "kiran", "Too many people");
	}

	@Test
	void reconnectingDoesNotResetTheDailyLimit() {
		VoiceLimiter limiter = new VoiceLimiter(10, 100, 2, 100, clock);
		limiter.use("asha");
		limiter.forget("asha");
		limiter.use("asha-again");
		clock.move(Duration.ofMinutes(5));
		assertRefused(limiter, "asha-again", "Today's");
		clock.move(Duration.ofDays(1));
		assertDoesNotThrow(() -> limiter.use("asha-again"));
	}

	@Test
	void eachPlayerHasADailyLimitThatReconnectingDoesNotReset() {
		VoiceLimiter limiter = new VoiceLimiter(10, 100, 100, 2, clock);
		limiter.use("asha");
		limiter.forget("asha");
		limiter.use("asha");
		assertThrows(VoiceException.class, () -> limiter.use("asha"));
		limiter.use("ravi");
	}
}
