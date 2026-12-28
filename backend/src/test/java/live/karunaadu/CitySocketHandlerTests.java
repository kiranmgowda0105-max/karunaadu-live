package live.karunaadu;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.socket.BinaryMessage;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Starts the real server and plays in the live city over real WebSocket connections. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT,
		properties = { "city.away-ms=900", "city.answer-ms=900", "voice.limit.per-player-per-day=2" })
class CitySocketHandlerTests {

	private static final byte[] WAV = AudioClipTests.wav(1, 100);

	@LocalServerPort
	private int port;

	@Autowired
	private JsonMapper json;

	@MockitoBean
	private SarvamClient sarvam;

	private final List<Client> clients = new ArrayList<>();

	private class Client extends TextWebSocketHandler {

		private final BlockingQueue<String> inbox = new LinkedBlockingQueue<>();
		private final String ticket;
		private final String device = UUID.randomUUID().toString();
		private WebSocketSession session;
		private String id;

		Client() throws Exception {
			ticket = UUID.randomUUID().toString();
			connect();
			clients.add(this);
		}

		void connect() throws Exception {
			session = new StandardWebSocketClient().execute(this, OnlyOurGameTests.ourPage(port), URI.create("ws://localhost:" + port + "/ws/city"))
				.get(5, TimeUnit.SECONDS);
			session.setTextMessageSizeLimit(4 * 1024 * 1024);
		}

		@Override
		protected void handleTextMessage(WebSocketSession session, TextMessage message) {
			inbox.add(message.getPayload());
		}

		void send(String message) throws Exception {
			session.sendMessage(new TextMessage(message));
		}

		JsonNode join(String room, String name, String language, double x) throws Exception {
			send("""
					{"type":"join","ticket":"%s","device":"%s","room":"%s","name":"%s","language":"%s","look":1,
					"x":%s,"z":0,"heading":0,"speed":0,"mode":"walking"}"""
				.formatted(ticket, device, room, name, language, x));
			JsonNode joined = expect("joined");
			id = joined.path("you").asString();
			return joined;
		}

		void move(double x) throws Exception {
			send("{\"type\":\"move\",\"x\":" + x
					+ ",\"z\":0,\"heading\":1,\"speed\":2,\"mode\":\"driving\",\"vehicle\":\"auto\"}");
		}

		void act(String type, String otherId) throws Exception {
			send("{\"type\":\"" + type + "\",\"id\":\"" + otherId + "\"}");
		}

		/** Waits for one kind of message. Other kinds arrive in between, so they are skipped. */
		JsonNode expect(String type) throws Exception {
			long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
			while (System.nanoTime() < end) {
				String message = inbox.poll(100, TimeUnit.MILLISECONDS);
				if (message != null && json.readTree(message).path("type").asString().equals(type)) {
					return json.readTree(message);
				}
			}
			return fail("expected '" + type + "' but it never arrived");
		}

		void expectNo(String type) throws Exception {
			Thread.sleep(300);
			for (String message : inbox) {
				assertFalse(json.readTree(message).path("type").asString().equals(type), message);
			}
		}
	}

	@AfterEach
	void closeAll() throws Exception {
		for (Client client : clients) {
			client.session.close();
		}
	}

	private Client[] pair(String room) throws Exception {
		Client asha = new Client();
		asha.join(room, "Asha", "hi-IN", 0);
		Client ravi = new Client();
		ravi.join(room, "Ravi", "kn-IN", 3);
		return new Client[] { asha, ravi };
	}

	private Client[] talking(String room) throws Exception {
		Client[] pair = pair(room);
		pair[0].act("ask", pair[1].id);
		pair[1].expect("asked");
		pair[1].send("{\"type\":\"answer\",\"yes\":true}");
		pair[0].expect("talk-started");
		pair[1].expect("talk-started");
		return pair;
	}

	private static String take(String id, double x) {
		return "{\"type\":\"take\",\"id\":\"" + id + "\",\"vehicle\":\"car\",\"paint\":2,\"x\":" + x
				+ ",\"z\":0,\"heading\":1}";
	}

	@Test
	void onlyOnePlayerGetsAVehicle() throws Exception {
		Client[] pair = pair("one-car");
		pair[0].send(take("w-centre-car", 2));
		assertEquals(pair[0].id, pair[0].expect("vehicle").path("vehicle").path("driver").asString());
		pair[1].send(take("w-centre-car", 2));
		assertTrue(pair[1].expect("take-refused").path("message").asString().contains("Asha"));
		// After Asha gets out somewhere else, it stands there and Ravi may take it, but only from close by.
		pair[0].send("{\"type\":\"park\",\"x\":300,\"z\":0,\"heading\":0}");
		JsonNode free = pair[1].expect("vehicle").path("vehicle");
		assertEquals("", free.path("driver").asString());
		assertEquals(300, free.path("x").asDouble());
		pair[1].send(take("w-centre-car", 2));
		assertTrue(pair[1].expect("take-refused").path("message").asString().contains("closer"));
		pair[1].move(298);
		pair[1].send(take("w-centre-car", 2));
		assertEquals(pair[1].id, pair[1].expect("vehicle").path("vehicle").path("driver").asString());
	}

	@Test
	void aVehicleIsFreeAgainWhenItsDriverLeaves() throws Exception {
		Client[] pair = pair("left-car");
		pair[0].send(take("t1", 2));
		assertEquals(pair[0].id, pair[1].expect("vehicle").path("vehicle").path("driver").asString());
		pair[0].send("{\"type\":\"leave\"}");
		assertEquals("", pair[1].expect("vehicle").path("vehicle").path("driver").asString());
		Client late = new Client();
		assertEquals("t1", late.join("left-car", "Late", "ta-IN", 0).path("vehicles").path(0).path("id").asString());
	}

	@Test
	void playersSeeEachOtherMove() throws Exception {
		Client asha = new Client();
		assertEquals(0, asha.join("move", "Asha", "hi-IN", 0).path("players").size());
		Client ravi = new Client();
		JsonNode card = ravi.join("move", "Ravi", "kn-IN", 3).path("players").get(0);
		assertEquals("Asha", card.path("name").asString());
		assertFalse(card.has("ticket") || card.has("device"), "secrets must not be shared");
		assertEquals("Ravi", asha.expect("player").path("player").path("name").asString());

		asha.move(12.5);
		JsonNode spot = ravi.expect("moves").path("spots").get(0);
		assertEquals(asha.id, spot.get(0).asString());
		assertEquals(12.5, spot.get(1).asDouble());
		assertEquals("auto", spot.get(6).asString());

		Client elsewhere = new Client();
		assertEquals(0, elsewhere.join("other-room", "Kiran", "en-IN", 0).path("players").size());
		asha.send("{\"type\":\"leave\"}");
		assertEquals(asha.id, ravi.expect("player-left").path("id").asString());
		elsewhere.expectNo("moves");
	}

	@Test
	void askDeclineAskAgainAcceptAndEnd() throws Exception {
		Client[] pair = pair("ask");
		pair[0].act("ask", pair[1].id);
		assertEquals(pair[0].id, pair[1].expect("asked").path("id").asString());
		// The person who asked must not be able to accept for the other person.
		pair[0].send("{\"type\":\"answer\",\"yes\":true}");
		pair[0].expectNo("talk-started");
		pair[1].send("{\"type\":\"answer\",\"yes\":false}");
		assertTrue(pair[0].expect("ask-ended").path("reason").asString().contains("Ravi"));

		pair[0].act("ask", pair[1].id);
		pair[1].expect("asked");
		pair[1].send("{\"type\":\"answer\",\"yes\":true}");
		pair[0].expect("talk-started");

		Client third = new Client();
		third.join("ask", "Kiran", "en-IN", 1);
		third.act("ask", pair[1].id);
		third.expect("error");

		pair[1].send("{\"type\":\"end\"}");
		assertTrue(pair[0].expect("talk-ended").path("reason").asString().contains("Ravi"));
	}

	@Test
	void askingNeedsToBeCloseAndIsForgottenWithoutAnAnswer() throws Exception {
		Client[] pair = pair("far");
		pair[0].move(200);
		pair[0].act("ask", pair[1].id);
		pair[0].expect("error");
		pair[0].move(5);
		pair[0].act("ask", pair[1].id);
		pair[1].expect("asked");
		assertTrue(pair[0].expect("ask-ended").path("reason").asString().contains("didn't answer"));
	}

	@Test
	void voiceReachesOnlyThePartner() throws Exception {
		when(sarvam.transcribe(any(), any())).thenReturn("नमस्ते");
		when(sarvam.translate("नमस्ते", "hi-IN", "kn-IN")).thenReturn("ನಮಸ್ಕಾರ");
		when(sarvam.speak("ನಮಸ್ಕಾರ", "kn-IN")).thenReturn(new AudioClip(new byte[] { 9 }, "audio/mpeg"));
		Client[] pair = talking("voice");
		Client nearby = new Client();
		nearby.join("voice", "Kiran", "en-IN", 1);

		pair[0].session.sendMessage(new BinaryMessage(WAV));
		pair[1].expect("translating");
		JsonNode line = pair[1].expect("line");
		assertEquals("नमस्ते", line.path("original").asString());
		assertTrue(line.path("voice").asString().startsWith("data:audio/wav;base64,"));
		assertEquals("ನಮಸ್ಕಾರ", pair[1].expect("line-translated").path("translated").asString());
		assertTrue(pair[1].expect("line-spoken").path("voice").asString().startsWith("data:audio/mpeg"));
		pair[1].expect("idle");
		assertFalse(pair[0].expect("line").has("voice"), "the speaker doesn't need their own voice back");
		pair[0].expect("line-translated");
		pair[0].expect("done");
		nearby.expectNo("line");
	}

	@Test
	void abusiveWordsAreNotDelivered() throws Exception {
		when(sarvam.transcribe(any(), any())).thenReturn("you BASTARD!");
		Client[] pair = talking("abuse");
		pair[0].session.sendMessage(new BinaryMessage(WAV));
		pair[0].expect("failed");
		pair[0].send("{\"type\":\"say\",\"text\":\"bitch\"}");
		pair[0].expect("failed");
		pair[1].expectNo("line");
	}

	@Test
	void afterTheDailyLimitTypingStillArrivesWithoutTranslation() throws Exception {
		when(sarvam.translate(any(), any(), any())).thenReturn("ಸರಿ");
		Client[] pair = talking("limit");
		for (int i = 0; i < 2; i++) {
			pair[0].send("{\"type\":\"say\",\"text\":\"ok\"}");
			pair[1].expect("line-translated");
			pair[0].expect("done");
		}
		pair[0].session.sendMessage(new BinaryMessage(WAV));
		assertTrue(pair[0].expect("failed").path("message").asString().contains("today"));
		verify(sarvam, never()).transcribe(any(), any());
		pair[0].send("{\"type\":\"say\",\"text\":\"still here\"}");
		assertEquals("still here", pair[1].expect("line").path("original").asString());
		pair[0].expect("done");
		pair[1].expectNo("line-translated");
	}

	@Test
	void aShortNetworkDropKeepsTheTalk() throws Exception {
		when(sarvam.translate(any(), any(), any())).thenReturn("ಸರಿ");
		Client[] pair = talking("drop");
		String id = pair[1].id;
		pair[1].session.close();
		while (!pair[0].expect("player").path("player").path("away").asBoolean()) {
			// Skip earlier updates until Ravi is shown as away.
		}
		pair[0].send("{\"type\":\"say\",\"text\":\"are you there\"}");
		pair[0].expect("done");

		pair[1].connect();
		JsonNode back = pair[1].join("drop", "Ravi", "kn-IN", 3);
		assertEquals(id, back.path("you").asString());
		assertEquals(pair[0].id, back.path("talkingTo").asString());
		assertEquals("are you there", pair[1].expect("line").path("original").asString());

		pair[1].session.close();
		pair[0].expect("talk-ended");
		assertEquals(id, pair[0].expect("player-left").path("id").asString());
	}

	@Test
	void blockEndsTheTalkAndStopsNewRequests() throws Exception {
		Client[] pair = talking("block");
		pair[0].act("report", pair[1].id);
		pair[0].expect("blocked");
		pair[1].expect("talk-ended");
		pair[1].act("ask", pair[0].id);
		pair[1].expect("error");
		pair[0].expectNo("asked");
	}

	@Test
	void aPlayerCanChangeTheirLanguage() throws Exception {
		Client one = new Client();
		one.join("LANG", "Asha", "ta-IN", 0);
		Client two = new Client();
		two.join("LANG", "Ravi", "te-IN", 1);
		one.send("{\"type\":\"language\",\"language\":\"bn-IN\"}");
		JsonNode news = two.expect("player");
		while (!news.path("player").path("language").asString().equals("bn-IN")) {
			news = two.expect("player");
		}
		one.send("{\"type\":\"language\",\"language\":\"xx-IN\"}");
		assertNotNull(one.expect("error"));
	}

	@Test
	void badMessagesGetAnErrorAndTheConnectionSurvives() throws Exception {
		Client client = new Client();
		String start = "{\"type\":\"join\",\"ticket\":\"" + client.ticket + "\",\"device\":\"" + client.device + "\",";
		for (String bad : List.of("not json", "null", "{}", "{\"type\":\"move\"}", "{\"type\":\"join\"}",
				start + "\"room\":\"a b!\",\"name\":\"X\",\"language\":\"hi-IN\",\"x\":0,\"z\":0,\"heading\":0,\"speed\":0}",
				start + "\"room\":\"ok\",\"name\":\"bitch\",\"language\":\"hi-IN\",\"x\":0,\"z\":0,\"heading\":0,\"speed\":0}",
				start + "\"room\":\"ok\",\"name\":\"X\",\"language\":\"hi-IN\",\"x\":1e99,\"z\":0,\"heading\":0,\"speed\":0}")) {
			client.send(bad);
			client.expect("error");
		}
		assertNotNull(client.join("ok", "Asha", "hi-IN", 0));
		client.send("{\"type\":\"dance\"}");
		client.expect("error");
		client.session.sendMessage(new BinaryMessage(WAV));
		client.expect("failed");
	}

	private JsonNode expectStage(Client client, String stage) throws Exception {
		JsonNode lesson = client.expect("lesson");
		assertEquals(stage, lesson.path("stage").asString());
		return lesson;
	}

	/** Asha learns from Ravi. Both send a clip, and the server compares the words with the phrase. */
	private void sayAndRepeat(Client asha, Client ravi, String words) throws Exception {
		when(sarvam.transcribe(any(), any())).thenReturn(words);
		ravi.session.sendMessage(new BinaryMessage(WAV));
		expectStage(asha, "repeat");
		assertTrue(asha.expect("lesson-voice").path("voice").asString().startsWith("data:audio/wav"));
		asha.expect("lesson-meaning");
		ravi.expect("done");
		asha.session.sendMessage(new BinaryMessage(WAV));
		assertEquals(words, expectStage(ravi, "judge").path("heard").asString());
		ravi.expect("lesson-voice");
		expectStage(asha, "judge");
		asha.expect("done");
	}

	@Test
	void aLocalTeachesThreePhrases() throws Exception {
		when(sarvam.speak(any(), any())).thenReturn(new AudioClip(new byte[] { 9 }, "audio/mpeg"));
		Client[] pair = talking("lesson");
		Client asha = pair[0];
		Client ravi = pair[1];
		asha.send("{\"type\":\"lesson\"}");
		assertEquals(ravi.id, expectStage(asha, "say").path("teacher").asString());
		expectStage(ravi, "say");

		// The learner can't go first, and a clip about something else is not passed on.
		asha.session.sendMessage(new BinaryMessage(WAV));
		asha.expect("failed");
		when(sarvam.transcribe(any(), any())).thenReturn("ನಮಸ್ಕಾರ");
		ravi.session.sendMessage(new BinaryMessage(WAV));
		ravi.expect("failed");
		asha.expectNo("lesson-voice");

		String[] phrases = { "ಇದು ಎಷ್ಟು?", "ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ", "ಧನ್ಯವಾದಗಳು" };
		for (int i = 0; i < 3; i++) {
			sayAndRepeat(asha, ravi, phrases[i]);
			asha.send("{\"type\":\"judge\",\"yes\":true}");
			asha.expect("error"); // Nobody can judge themselves.
			ravi.send("{\"type\":\"judge\",\"yes\":true}");
			// Every phrase was right at once: 20 points for the newcomer and 10 Guru points for the local.
			assertEquals(20 * (i + 1), asha.expect("rewards").path("rewards").path("kannada").asInt());
			assertEquals(10 * (i + 1), ravi.expect("rewards").path("rewards").path("guru").asInt());
			if (i == 2) {
				assertEquals(1, asha.expect("rewards").path("rewards").path("stamps").asInt());
			}
			expectStage(asha, i == 2 ? "done" : "say");
			expectStage(ravi, i == 2 ? "done" : "say");
		}
		// The meaning of each phrase is our own text, so it is never translated.
		verify(sarvam, never()).translate(any(), any(), any());
	}

	@Test
	void aLessonNeedsOneKannadaSpeaker() throws Exception {
		Client one = new Client();
		one.join("nolesson", "Asha", "hi-IN", 0);
		Client two = new Client();
		two.join("nolesson", "Kiran", "en-IN", 1);
		one.send("{\"type\":\"lesson\"}");
		one.expect("error");
		one.act("ask", two.id);
		two.expect("asked");
		two.send("{\"type\":\"answer\",\"yes\":true}");
		one.expect("talk-started");
		one.send("{\"type\":\"lesson\"}");
		one.expect("error");
		two.expectNo("lesson");
	}

	@Test
	void aReturningPlayerGetsTheLessonBack() throws Exception {
		Client[] pair = talking("lessonback");
		pair[1].send("{\"type\":\"lesson\"}");
		expectStage(pair[1], "say");
		pair[0].session.close();
		pair[0].connect();
		pair[0].join("lessonback", "Asha", "hi-IN", 0);
		expectStage(pair[0], "say");
		pair[0].send("{\"type\":\"stop-lesson\"}");
		pair[1].expect("lesson-ended");
	}
}
