package live.karunaadu;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketSession;

/**
 * Remembers which players are in which room.
 * Methods are synchronized because each player's messages can arrive on a different thread.
 */
@Component
public class RoomRegistry {

	private static final int MAX_PLAYERS = 2;

	private final Map<String, Set<WebSocketSession>> rooms = new HashMap<>();

	/** Adds the player. Returns false if two other people are already in the room. */
	public synchronized boolean join(String roomId, WebSocketSession player) {
		Set<WebSocketSession> players = rooms.computeIfAbsent(roomId, id -> new HashSet<>());
		if (players.contains(player)) {
			return true;
		}
		if (players.size() >= MAX_PLAYERS) {
			return false;
		}
		players.add(player);
		return true;
	}

	/** Removes the player, and the room too once it is empty. */
	public synchronized void leave(String roomId, WebSocketSession player) {
		Set<WebSocketSession> players = rooms.get(roomId);
		if (players == null) {
			return;
		}
		players.remove(player);
		if (players.isEmpty()) {
			rooms.remove(roomId);
		}
	}

	/** Returns a copy of everyone in the room except this player. */
	public synchronized List<WebSocketSession> others(String roomId, WebSocketSession player) {
		Set<WebSocketSession> players = rooms.get(roomId);
		if (players == null) {
			return List.of();
		}
		List<WebSocketSession> others = new ArrayList<>(players);
		others.remove(player);
		return others;
	}
}
