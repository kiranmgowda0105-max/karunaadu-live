package live.karunaadu;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.socket.WebSocketHttpHeaders;

class OnlyOurGameTests {

	private final OnlyOurGame game = new OnlyOurGame("https://game.example/, https://second.example");

	/** The headers of a browser that has our own page open. Other tests use it too. */
	static WebSocketHttpHeaders ourPage(int port) {
		WebSocketHttpHeaders headers = new WebSocketHttpHeaders();
		headers.setOrigin("http://localhost:" + port);
		return headers;
	}

	private int ask(String method, String path, String origin) throws Exception {
		var request = new MockHttpServletRequest(method, path);
		request.setScheme("https");
		request.setServerName("server.example");
		request.setServerPort(443);
		if (origin != null) {
			request.addHeader("Origin", origin);
		}
		var response = new MockHttpServletResponse();
		game.doFilter(request, response, new MockFilterChain());
		return response.getStatus();
	}

	@Test
	void ourPagesMayConnect() throws Exception {
		assertThat(ask("GET", "/ws/city", "https://game.example")).isEqualTo(200);
		assertThat(ask("GET", "/ws/city", "https://second.example")).isEqualTo(200);
		assertThat(ask("GET", "/ws/city", "https://server.example")).isEqualTo(200);
		assertThat(ask("POST", "/api/recall", "https://game.example")).isEqualTo(200);
	}

	@Test
	void othersMayNot() throws Exception {
		assertThat(ask("GET", "/ws/city", "https://evil.example")).isEqualTo(403);
		assertThat(ask("GET", "/ws/city", null)).isEqualTo(403);
		assertThat(ask("POST", "/api/ai-talks", null)).isEqualTo(403);
		assertThat(ask("POST", "/api/ai-talks", "https://game.example.evil.example")).isEqualTo(403);
	}

	@Test
	void everyoneMaySeeThatWeAreAwake() throws Exception {
		assertThat(ask("GET", "/health", null)).isEqualTo(200);
	}
}
