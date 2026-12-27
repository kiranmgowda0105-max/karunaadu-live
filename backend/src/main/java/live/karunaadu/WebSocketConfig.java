package live.karunaadu;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

/** Sends every connection at /ws/talk to VoiceSocketHandler. */
@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

	private final VoiceSocketHandler voiceSocketHandler;

	public WebSocketConfig(VoiceSocketHandler voiceSocketHandler) {
		this.voiceSocketHandler = voiceSocketHandler;
	}

	@Override
	public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
		registry.addHandler(voiceSocketHandler, "/ws/talk");
	}
}
