package live.karunaadu;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Starts the real server and talks to it over real WebSocket connections. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
class VoiceSocketHandlerTests {

	@LocalServerPort
	private int port;

	@Autowired
	private JsonMapper json;

	private final List<Client> clients = new ArrayList<>();

	private class Client extends TextWebSocketHandler {

		private final BlockingQueue<String> inbox = new LinkedBlockingQueue<>();
		private final WebSocketSession session;

		Client() throws Exception {
			session = new StandardWebSocketClient().execute(this, "ws://localhost:" + port + "/ws/talk")
				.get(5, TimeUnit.SECONDS);
			clients.add(this);
		}

		@Override
		protected void handleTextMessage(WebSocketSession session, TextMessage message) {
			inbox.add(message.getPayload());
		}

		void send(String message) throws Exception {
			session.sendMessage(new TextMessage(message));
		}

		void join(String room, String name, String language) throws Exception {
			send("""
					{"type":"join","room":"%s","name":"%s","language":"%s"}""".formatted(room, name, language));
		}

		JsonNode expect(String type) throws Exception {
			String message = inbox.poll(5, TimeUnit.SECONDS);
			assertNotNull(message, "expected '" + type + "' but nothing arrived");
			JsonNode node = json.readTree(message);
			assertEquals(type, node.path("type").asString(), message);
			return node;
		}
	}

	@AfterEach
	void closeAll() throws Exception {
		for (Client client : clients) {
			client.session.close();
		}
	}

	@Test
	void partnersMeetTalkAndLeave() throws Exception {
		Client asha = new Client();
		asha.join("meet", "Asha", "hi-IN");
		asha.expect("joined");

		Client ravi = new Client();
		ravi.join("meet", "Ravi", "kn-IN");
		ravi.expect("joined");
		assertEquals("Asha", ravi.expect("partner").path("name").asString());
		JsonNode partner = asha.expect("partner");
		assertEquals("Ravi", partner.path("name").asString());
		assertEquals("kn-IN", partner.path("language").asString());

		asha.send("{\"type\":\"text\",\"text\":\"ನಮಸ್ಕಾರ\"}");
		JsonNode text = ravi.expect("text");
		assertEquals("Asha", text.path("from").asString());
		assertEquals("ನಮಸ್ಕಾರ", text.path("text").asString());

		ravi.session.close();
		asha.expect("partner-left");
	}

	@Test
	void messagesStayInTheirRoomAndThirdPlayerIsRefused() throws Exception {
		Client asha = new Client();
		asha.join("full", "Asha", "hi-IN");
		asha.expect("joined");
		Client ravi = new Client();
		ravi.join("full", "Ravi", "kn-IN");
		ravi.expect("joined");
		ravi.expect("partner");
		asha.expect("partner");

		Client outsider = new Client();
		outsider.join("full", "Kiran", "en-IN");
		outsider.expect("error");
		outsider.join("elsewhere", "Kiran", "en-IN");
		outsider.expect("joined");

		asha.send("{\"type\":\"text\",\"text\":\"private\"}");
		ravi.expect("text");
		assertNull(outsider.inbox.poll(300, TimeUnit.MILLISECONDS));
	}

	@Test
	void badMessagesGetAnErrorAndTheConnectionSurvives() throws Exception {
		Client client = new Client();
		for (String bad : List.of("not json", "null", "{}", "{\"type\":\"dance\"}", "{\"type\":\"text\",\"text\":\"hi\"}",
				"{\"type\":\"join\",\"room\":\"a b!\",\"name\":\"X\",\"language\":\"hi-IN\"}",
				"{\"type\":\"join\",\"room\":\"ok\",\"name\":\"\",\"language\":\"hi-IN\"}",
				"{\"type\":\"join\",\"room\":\"ok\",\"name\":\"X\"}")) {
			client.send(bad);
			client.expect("error");
		}
		client.join("recovered", "Asha", "hi-IN");
		client.expect("joined");
	}
}
