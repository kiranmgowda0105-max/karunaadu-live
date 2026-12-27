package live.karunaadu;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class HealthControllerTests {

	@Test
	void reportsWhetherTheKeyIsLoaded() {
		assertEquals("ok", new HealthController("").health().status());
		assertFalse(new HealthController("").health().sarvamKeyLoaded());
		assertTrue(new HealthController("test-key").health().sarvamKeyLoaded());
	}
}
