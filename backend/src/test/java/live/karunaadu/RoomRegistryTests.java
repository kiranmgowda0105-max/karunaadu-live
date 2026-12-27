package live.karunaadu;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.springframework.web.socket.WebSocketSession;

class RoomRegistryTests {

	private final RoomRegistry registry = new RoomRegistry();
	private final WebSocketSession asha = mock(WebSocketSession.class);
	private final WebSocketSession ravi = mock(WebSocketSession.class);
	private final WebSocketSession third = mock(WebSocketSession.class);

	@Test
	void playersInOneRoomSeeEachOther() {
		assertTrue(registry.join("room1", asha));
		assertTrue(registry.join("room1", ravi));
		assertEquals(List.of(ravi), registry.others("room1", asha));
		assertEquals(List.of(asha), registry.others("room1", ravi));
	}

	@Test
	void thirdPlayerIsRefusedUntilSomeoneLeaves() {
		registry.join("room1", asha);
		registry.join("room1", ravi);
		assertFalse(registry.join("room1", third));
		assertTrue(registry.join("room1", asha), "joining again is harmless");

		registry.leave("room1", asha);
		assertTrue(registry.join("room1", third));
		assertEquals(List.of(third), registry.others("room1", ravi));
	}

	@Test
	void roomsAreSeparate() {
		registry.join("room1", asha);
		registry.join("room2", ravi);
		assertEquals(List.of(), registry.others("room1", asha));
	}

	@Test
	void unknownRoomIsSafe() {
		registry.leave("nowhere", asha);
		assertEquals(List.of(), registry.others("nowhere", asha));
	}

	@Test
	void onlyTwoGetInWhenManyJoinAtOnce() throws Exception {
		try (var pool = Executors.newFixedThreadPool(8)) {
			for (int round = 0; round < 200; round++) {
				String room = "busy" + round;
				List<Callable<Boolean>> joins = new ArrayList<>();
				for (int i = 0; i < 8; i++) {
					WebSocketSession player = mock(WebSocketSession.class);
					joins.add(() -> registry.join(room, player));
				}
				int joined = 0;
				for (Future<Boolean> result : pool.invokeAll(joins)) {
					if (result.get()) {
						joined++;
					}
				}
				assertEquals(2, joined);
			}
		}
	}
}
