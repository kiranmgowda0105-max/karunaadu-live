package live.karunaadu;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

// WebSocket limits need a real server, not the default fake one.
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class KarunaaduApplicationTests {

	@Test
	void contextLoads() {
	}

}
