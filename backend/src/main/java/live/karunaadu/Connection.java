package live.karunaadu;

import java.io.IOException;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

/**
 * One open line to one browser. Messages wait in a queue and a light thread sends them in order.
 * So send() never waits, and one slow phone cannot hold up the other players.
 */
class Connection {

	private static final Logger log = LoggerFactory.getLogger(Connection.class);
	/** A phone that is this far behind is not really connected any more. */
	private static final int MAX_WAITING = 400;
	private static final int TOO_BUSY_FOR_MOVES = 5;

	private final WebSocketSession session;
	private final BlockingQueue<String> waiting = new LinkedBlockingQueue<>(MAX_WAITING);
	private final Thread sender;
	private volatile long lastHeard = System.nanoTime();

	Connection(WebSocketSession session) {
		this.session = session;
		this.sender = Thread.ofVirtual().name("send-" + session.getId()).start(this::sendAll);
	}

	/** Called for every message from the browser. The page sends a ping every 5 seconds. */
	void heard() {
		lastHeard = System.nanoTime();
	}

	/** A phone that lost its network can't say so. Silence is the only sign. */
	boolean isSilentFor(long ms) {
		return System.nanoTime() - lastHeard > ms * 1_000_000;
	}

	void send(String message) {
		if (!waiting.offer(message)) {
			close();
		}
	}

	/** Old positions are useless, so a slow phone skips some instead of falling behind. */
	void sendMoves(String message) {
		if (waiting.size() < TOO_BUSY_FOR_MOVES) {
			send(message);
		}
	}

	/** Stops the sender and closes the line. Runs on its own thread because closing can wait for the network. */
	void close() {
		sender.interrupt();
		Thread.ofVirtual().start(() -> {
			try {
				session.close(CloseStatus.NORMAL);
			}
			catch (IOException | RuntimeException e) {
				log.debug("Connection {} was already closed", session.getId());
			}
		});
	}

	private void sendAll() {
		try {
			while (true) {
				session.sendMessage(new TextMessage(waiting.take()));
			}
		}
		catch (InterruptedException e) {
			// close() asked us to stop.
		}
		catch (IOException | RuntimeException e) {
			log.debug("Connection {} stopped: {}", session.getId(), e.toString());
			close();
		}
	}
}
