package live.karunaadu;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class TextSafetyTests {

	private final TextSafety safety = new TextSafety();

	@Test
	void blocksAbuseInAllThreeLanguages() {
		assertTrue(safety.isAbusive("You Bastard!"));
		assertTrue(safety.isAbusive("अरे चूतिया, सुन"));
		assertTrue(safety.isAbusive("ಲೋ ಬೋಳಿಮಗನೆ!"));
	}

	@Test
	void allowsOrdinaryMessages() {
		assertFalse(safety.isAbusive("ನಮಸ್ಕಾರ, ಇದು ಎಷ್ಟು?"));
		assertFalse(safety.isAbusive("यह कितने का है?"));
		assertFalse(safety.isAbusive("Swalpa kadime maadi"));
		assertFalse(safety.isAbusive(""));
	}
}
