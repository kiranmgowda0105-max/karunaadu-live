package live.karunaadu;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CountDownLatch;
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

/** Starts the real server and talks to it over real WebSocket connections. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "voice.limit.per-player-per-minute=3")
class VoiceSocketHandlerTests {

	@LocalServerPort
	private int port;

	@Autowired
	private JsonMapper json;

	/** Stands in for the real Sarvam, so tests are free and repeatable. */
	@MockitoBean
	private SarvamClient sarvam;

	private static final byte[] WEBM = { 0x1A, 0x45, (byte) 0xDF, (byte) 0xA3, 1, 2, 3 };

	private final List<Client> clients = new ArrayList<>();

	private class Client extends TextWebSocketHandler {

		private final BlockingQueue<String> inbox = new LinkedBlockingQueue<>();
		private final WebSocketSession session;

		Client() throws Exception {
			session = new StandardWebSocketClient().execute(this, OnlyOurGameTests.ourPage(port), URI.create("ws://localhost:" + port + "/ws/talk"))
				.get(5, TimeUnit.SECONDS);
			session.setTextMessageSizeLimit(4 * 1024 * 1024);
			clients.add(this);
		}

		@Override
		protected void handleTextMessage(WebSocketSession session, TextMessage message) {
			inbox.add(message.getPayload());
		}

		void send(String message) throws Exception {
			session.sendMessage(new TextMessage(message));
		}

		void sendVoice(byte[] audio) throws Exception {
			session.sendMessage(new BinaryMessage(audio));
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

	/** Puts Asha (Hindi) and a partner in one room, with their greetings already read. */
	private Client[] pair(String room, String partnerLanguage) throws Exception {
		Client asha = new Client();
		asha.join(room, "Asha", "hi-IN");
		asha.expect("joined");
		Client ravi = new Client();
		ravi.join(room, "Ravi", partnerLanguage);
		ravi.expect("joined");
		ravi.expect("partner");
		asha.expect("partner");
		return new Client[] { asha, ravi };
	}

	@Test
	void voiceIsTranslatedForThePartner() throws Exception {
		when(sarvam.transcribe(any(), eq("hi-IN"))).thenReturn("यह कितने का है?");
		when(sarvam.translate("यह कितने का है?", "hi-IN", "kn-IN")).thenReturn("ಇದು ಎಷ್ಟು?");
		when(sarvam.speak("ಇದು ಎಷ್ಟು?", "kn-IN")).thenReturn(new AudioClip(new byte[] { 9, 8, 7 }, "audio/mpeg"));
		Client[] pair = pair("voice", "kn-IN");

		// Bigger than the 8 KB default, to prove the raised limit works.
		byte[] clip = java.util.Arrays.copyOf(WEBM, 300_000);
		pair[0].sendVoice(clip);

		pair[1].expect("partner-translating");
		JsonNode voice = pair[1].expect("voice");
		assertEquals("Asha", voice.path("from").asString());
		String id = voice.path("id").asString();
		assertEquals("यह कितने का है?", voice.path("original").asString());
		assertEquals("hi-IN", voice.path("language").asString());
		assertEquals("data:audio/webm;base64," + java.util.Base64.getEncoder().encodeToString(clip),
				voice.path("realVoice").asString());

		JsonNode text = pair[1].expect("voice-translated");
		assertEquals(id, text.path("id").asString());
		assertEquals("ಇದು ಎಷ್ಟು?", text.path("translated").asString());
		JsonNode spoken = pair[1].expect("voice-spoken");
		assertEquals(id, spoken.path("id").asString());
		assertEquals("data:audio/mpeg;base64,CQgH", spoken.path("translatedVoice").asString());
		pair[1].expect("partner-idle");

		assertEquals(id, pair[0].expect("voice-sent").path("id").asString());
		assertEquals("ಇದು ಎಷ್ಟು?", pair[0].expect("voice-translated").path("translated").asString());
		pair[0].expect("voice-done");
	}

	@Test
	void realVoiceArrivesBeforeTheTranslationIsReady() throws Exception {
		CountDownLatch release = new CountDownLatch(1);
		when(sarvam.transcribe(any(), any())).thenReturn("यह कितने का है?");
		when(sarvam.translate(any(), any(), any())).thenAnswer(call -> {
			release.await(10, TimeUnit.SECONDS);
			throw new VoiceException("Sarvam is down");
		});
		Client[] pair = pair("early", "kn-IN");
		pair[0].sendVoice(WEBM);
		pair[1].expect("partner-translating");
		pair[1].expect("voice");
		pair[0].expect("voice-sent");

		// If translating then fails, both players are told and can carry on.
		release.countDown();
		pair[1].expect("partner-idle");
		pair[0].expect("voice-failed");
	}

	@Test
	void sameLanguagePlaysTheRealVoice() throws Exception {
		when(sarvam.transcribe(any(), eq("hi-IN"))).thenReturn("नमस्ते");
		Client[] pair = pair("same", "hi-IN");
		pair[0].sendVoice(WEBM);
		pair[1].expect("partner-translating");
		JsonNode voice = pair[1].expect("voice");
		assertEquals("data:audio/webm;base64," + java.util.Base64.getEncoder().encodeToString(WEBM),
				voice.path("realVoice").asString());
		pair[1].expect("partner-idle");
		pair[0].expect("voice-sent");
		pair[0].expect("voice-done");
		verify(sarvam, org.mockito.Mockito.never()).translate(any(), any(), any());
	}

	@Test
	void undeliverableVoiceTellsBothPlayers() throws Exception {
		Client[] pair = pair("failed", "kn-IN");

		when(sarvam.transcribe(any(), any())).thenReturn("you BASTARD!");
		pair[0].sendVoice(WEBM);
		pair[1].expect("partner-translating");
		pair[1].expect("partner-idle");
		pair[0].expect("voice-failed");

		when(sarvam.transcribe(any(), any())).thenThrow(new VoiceException("Sarvam is down"));
		pair[0].sendVoice(WEBM);
		pair[1].expect("partner-translating");
		pair[1].expect("partner-idle");
		assertEquals("Sarvam is down", pair[0].expect("voice-failed").path("message").asString());

		pair[0].sendVoice(new byte[] { 1, 2, 3 });
		pair[1].expect("partner-translating");
		pair[1].expect("partner-idle");
		pair[0].expect("voice-failed");

		pair[0].send("{\"type\":\"text\",\"text\":\"bitch\"}");
		pair[0].expect("error");
		assertNull(pair[1].inbox.poll(300, TimeUnit.MILLISECONDS));
	}

	@Test
	void slowTranslationBlocksOnlyASecondClip() throws Exception {
		CountDownLatch release = new CountDownLatch(1);
		when(sarvam.transcribe(any(), any())).thenAnswer(call -> {
			release.await(5, TimeUnit.SECONDS);
			return "नमस्ते";
		});
		Client[] pair = pair("slow", "hi-IN");
		pair[0].sendVoice(WEBM);
		pair[1].expect("partner-translating");
		pair[0].sendVoice(WEBM);
		pair[0].expect("error");
		pair[0].send("{\"type\":\"text\",\"text\":\"still here\"}");
		pair[1].expect("text");

		// The partner leaves while the first clip is still being translated.
		pair[1].session.close();
		pair[0].expect("partner-left");
		release.countDown();
		pair[0].expect("voice-failed");
	}

	@Test
	void tooManyVoiceMessagesAreRefusedWithoutCallingSarvam() throws Exception {
		when(sarvam.transcribe(any(), any())).thenReturn("नमस्ते");
		Client[] pair = pair("limit", "hi-IN");
		for (int i = 0; i < 3; i++) {
			pair[0].sendVoice(WEBM);
			pair[1].expect("partner-translating");
			pair[1].expect("voice");
			pair[1].expect("partner-idle");
			pair[0].expect("voice-sent");
			pair[0].expect("voice-done");
		}
		pair[0].sendVoice(WEBM);
		pair[0].expect("voice-failed");
		verify(sarvam, org.mockito.Mockito.times(3)).transcribe(any(), any());

		pair[0].send("{\"type\":\"ping\"}");
		pair[0].send("{\"type\":\"text\",\"text\":\"typing still works\"}");
		pair[1].expect("text");
	}

	@Test
	void sayingLeaveFreesTheRoomBeforeTheConnectionCloses() throws Exception {
		Client[] pair = pair("leave", "hi-IN");
		pair[1].send("{\"type\":\"leave\"}");
		pair[0].expect("partner-left");

		Client next = new Client();
		next.join("leave", "Kiran", "kn-IN");
		next.expect("joined");
		next.expect("partner");
		pair[0].expect("partner");

		// Closing afterwards must not announce the same person leaving twice.
		pair[1].session.close();
		assertNull(pair[0].inbox.poll(300, TimeUnit.MILLISECONDS));
	}

	@Test
	void voiceNeedsAPartner() throws Exception {
		Client alone = new Client();
		alone.sendVoice(WEBM);
		alone.expect("voice-failed");
		alone.join("alone", "Asha", "hi-IN");
		alone.expect("joined");
		alone.sendVoice(WEBM);
		alone.expect("voice-failed");
	}
}
